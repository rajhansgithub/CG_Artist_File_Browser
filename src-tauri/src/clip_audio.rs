//! The sound of a video clip as plain mono samples, for the waveform and frequency views of the video compare.
//! The file is streamed packet by packet, so a clip of several gigabytes never sits in memory; only the samples do.
//! Codecs: AAC-LC, MP2, MP3, ALAC, FLAC, PCM, ADPCM and Vorbis in MP4, MOV, MKV and WebM. For anything else
//! (Opus, for one) this returns an error and the viewer decodes the clip with the webview's own decoder instead.

use std::collections::HashSet;
use std::fs::File;
use std::path::Path;
use std::sync::{LazyLock, Mutex};

use symphonia::core::codecs::audio::AudioDecoderOptions;
use symphonia::core::errors::Error;
use symphonia::core::formats::probe::Hint;
use symphonia::core::formats::{FormatOptions, TrackType};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;

/// About 10 minutes at 48 kHz (60 MB). Longer clips are averaged down to fit, which only narrows the frequency view.
const TARGET_SAMPLES: f64 = 30_000_000.0;
/// Where decoding stops when a file does not state its length
const MAX_SAMPLES: usize = 60_000_000;
/// A hole in the sound longer than this is filled with silence, so the picture and the waveform stay lined up
const GAP_SECONDS: f64 = 0.05;

pub const CANCELLED: &str = "cancelled";

static CANCELLED_JOBS: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(|| Mutex::new(HashSet::new()));

fn take_cancelled(job_id: &str) -> bool {
    CANCELLED_JOBS.lock().map(|mut jobs| jobs.remove(job_id)).unwrap_or(false)
}

#[derive(Debug)]
pub struct ClipAudio {
    /// Samples per second; 0 when the clip has no sound
    pub rate: u32,
    pub samples: Vec<i16>,
}

impl ClipAudio {
    /// Little endian: the rate (u32), then the samples (i16)
    fn into_bytes(self) -> Vec<u8> {
        let mut out = Vec::with_capacity(4 + self.samples.len() * 2);
        out.extend_from_slice(&self.rate.to_le_bytes());
        for s in &self.samples {
            out.extend_from_slice(&s.to_le_bytes());
        }
        out
    }
}

pub fn decode(path: &Path, stop: impl Fn() -> bool) -> Result<ClipAudio, String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }
    let stream = MediaSourceStream::new(Box::new(file), Default::default());
    let mut format = symphonia::default::get_probe()
        .probe(&hint, stream, FormatOptions::default(), MetadataOptions::default())
        .map_err(|e| e.to_string())?;

    let Some(track) = format.default_track(TrackType::Audio) else {
        // A track the reader does not know has no type: that is "cannot tell", not "silent"
        if format.tracks().iter().any(|t| t.track_type().is_none()) {
            return Err("unknown track in this clip".into());
        }
        return Ok(ClipAudio { rate: 0, samples: Vec::new() });
    };
    let track_id = track.id;
    let time_base = track.time_base;
    let params = track.codec_params.as_ref().and_then(|p| p.audio()).ok_or("no audio parameters")?;
    let seconds = time_base
        .zip(track.duration)
        .and_then(|(tb, d)| tb.calc_duration(d))
        .map(|t| t.as_secs_f64())
        .unwrap_or(0.0);
    let mut decoder = symphonia::default::get_codecs()
        .make_audio_decoder(params, &AudioDecoderOptions::default())
        .map_err(|e| e.to_string())?;

    // The MP4 reader does not apply the edit list, so sound that starts late (or early) is moved here
    let edit_offset = crate::media_info::mp4_audio_offset(path);
    let mut skip = 0usize; // source samples before the clip's start

    let mut source_rate = 0u32;
    let mut step = 1usize; // source samples averaged into one
    let mut samples: Vec<i16> = Vec::new();
    let mut block: Vec<f32> = Vec::new();
    let (mut sum, mut count) = (0f32, 0usize);

    loop {
        if stop() {
            return Err(CANCELLED.into());
        }
        let packet = match format.next_packet() {
            Ok(Some(packet)) => packet,
            Ok(None) => break,
            // A clip that was cut off still shows the part that is there
            Err(_) if !samples.is_empty() => break,
            Err(e) => return Err(e.to_string()),
        };
        if packet.track_id != track_id {
            continue;
        }
        let audio = match decoder.decode(&packet) {
            Ok(audio) => audio,
            Err(Error::DecodeError(_)) => continue,
            Err(e) => return Err(e.to_string()),
        };
        let channels = audio.num_planes();
        if channels == 0 || audio.frames() == 0 {
            continue;
        }
        if source_rate == 0 {
            source_rate = audio.spec().rate();
            skip = ((-edit_offset).max(0.0) * source_rate as f64) as usize;
            step = ((seconds * source_rate as f64 / TARGET_SAMPLES).ceil() as usize).max(1);
        }

        if let Some(start) = time_base.and_then(|tb| tb.calc_time(packet.pts)) {
            let rate = source_rate as f64 / step as f64;
            let at = ((start.as_secs_f64() + edit_offset) * rate).max(0.0) as usize;
            if at > samples.len() + (GAP_SECONDS * rate) as usize {
                samples.resize(at.min(MAX_SAMPLES), 0);
            }
        }

        block.resize(audio.samples_interleaved(), 0.0);
        audio.copy_to_slice_interleaved(&mut block);
        let dropped = skip.min(audio.frames());
        skip -= dropped;
        for frame in block.chunks_exact(channels).skip(dropped) {
            sum += frame.iter().sum::<f32>() / channels as f32;
            count += 1;
            if count == step {
                samples.push(((sum / step as f32).clamp(-1.0, 1.0) * 32767.0) as i16);
                sum = 0.0;
                count = 0;
            }
        }
        if samples.len() >= MAX_SAMPLES {
            break;
        }
    }

    if samples.is_empty() {
        return Err("no sound could be decoded".into());
    }
    Ok(ClipAudio { rate: (source_rate as f64 / step as f64).round() as u32, samples })
}

// IPC: Decode the sound of a clip. `job_id` lets the viewer drop a decode it no longer needs.
#[tauri::command]
pub async fn decode_clip_audio(file_path: String, job_id: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let result = decode(Path::new(&file_path), || take_cancelled(&job_id));
        take_cancelled(&job_id); // a cancel that came too late must not stay in the list
        result.map(ClipAudio::into_bytes)
    })
    .await
    .map_err(|e| e.to_string())?
    .map(tauri::ipc::Response::new)
}

#[tauri::command]
pub fn cancel_clip_audio(job_id: String) {
    if let Ok(mut jobs) = CANCELLED_JOBS.lock() {
        jobs.insert(job_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // A one second MOV would need an encoder; a WAV goes through the same demux and decode path
    fn wav(rate: u32, frames: usize) -> Vec<u8> {
        let data_len = (frames * 4) as u32;
        let mut b = Vec::new();
        b.extend_from_slice(b"RIFF");
        b.extend_from_slice(&(36 + data_len).to_le_bytes());
        b.extend_from_slice(b"WAVEfmt ");
        b.extend_from_slice(&16u32.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&2u16.to_le_bytes());
        b.extend_from_slice(&rate.to_le_bytes());
        b.extend_from_slice(&(rate * 4).to_le_bytes());
        b.extend_from_slice(&4u16.to_le_bytes());
        b.extend_from_slice(&16u16.to_le_bytes());
        b.extend_from_slice(b"data");
        b.extend_from_slice(&data_len.to_le_bytes());
        for _ in 0..frames {
            b.extend_from_slice(&16000i16.to_le_bytes()); // left
            b.extend_from_slice(&0i16.to_le_bytes()); // right
        }
        b
    }

    fn temp(name: &str, bytes: &[u8]) -> std::path::PathBuf {
        let path = std::env::temp_dir().join(format!("cgafb-{}-{name}", std::process::id()));
        std::fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn stereo_is_mixed_to_mono_at_the_source_rate() {
        let path = temp("mix.wav", &wav(48000, 48000));
        let audio = decode(&path, || false).unwrap();
        std::fs::remove_file(&path).ok();
        assert_eq!(audio.rate, 48000);
        assert_eq!(audio.samples.len(), 48000);
        assert!((audio.samples[1000] - 8000).abs() <= 2);
        assert_eq!(audio.into_bytes().len(), 4 + 96000);
    }

    #[test]
    fn a_dropped_job_stops() {
        let path = temp("stop.wav", &wav(48000, 48000));
        let result = decode(&path, || true);
        std::fs::remove_file(&path).ok();
        assert_eq!(result.unwrap_err(), CANCELLED);
    }

    #[test]
    fn a_file_that_is_no_clip_is_an_error() {
        let path = temp("junk.mp4", b"not a clip at all");
        let result = decode(&path, || false);
        std::fs::remove_file(&path).ok();
        assert!(result.is_err());
    }

    // cargo test clip_audio_files -- --ignored --nocapture, with CLIPS="a.mp4;b.mov"
    #[test]
    #[ignore = "needs real clips"]
    fn clip_audio_files() {
        for path in std::env::var("CLIPS").unwrap_or_default().split(';').filter(|p| !p.is_empty()) {
            let start = std::time::Instant::now();
            match decode(Path::new(path), || false) {
                Ok(a) => {
                    let peak = a.samples.iter().map(|s| s.unsigned_abs()).max().unwrap_or(0);
                    let first = a.samples.iter().position(|s| s.unsigned_abs() > 1000);
                    println!(
                        "{path}: {} Hz, {:.3} s, peak {peak}, first sound {:?}, {:?}",
                        a.rate,
                        a.samples.len() as f64 / a.rate.max(1) as f64,
                        first.map(|f| f as f64 / a.rate.max(1) as f64),
                        start.elapsed()
                    );
                }
                Err(e) => println!("{path}: error {e}"),
            }
        }
    }
}
