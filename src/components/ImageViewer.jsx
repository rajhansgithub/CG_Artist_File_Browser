import React, { useState, useEffect, useRef } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Camera,
  Check
} from 'lucide-react';
import { isQuickLookNavKey } from '../utils/quickLook';
import { formatBytes, isTxTexFormat } from '../utils/formatHelpers';
import { decodeTiffToRGBA } from '../utils/tiffDecoder';
import { opened, openFailed } from '../achievements/observer.js';
import BurnIns from './BurnIns';

export default function ImageViewer({
  asset,
  allFolderItems = [],
  onClose,
  onSelectAsset,
  onRevealInExplorer,
  floating = false
}) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [displaySrc, setDisplaySrc] = useState(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState(null);
  const [snapshotFeedback, setSnapshotFeedback] = useState(false);
  const containerRef = useRef(null);

  // Zoom control via Hold Z + Drag Left/Right
  const [isZActive, setIsZActive] = useState(false);
  const isZPressedRef = useRef(false);
  const isDraggingZoomRef = useRef(false);
  const dragStartXRef = useRef(0);
  const startScaleRef = useRef(1.0);
  const lastClickTimeRef = useRef(0);

  // List of all image and texture assets in current folder
  const imageAssets = allFolderItems.filter(
    (item) => !item.isDirectory && (item.category === 'image' || item.category === 'texture') && !isTxTexFormat(item.extension)
  );
  const currentIndex = imageAssets.findIndex((item) => item.path === asset?.path);

  // Clean up blob URL on unmount or file switch
  const blobUrlRef = useRef(null);

  // Reset transforms and load image source (supports full TIFF / TGA decoding)
  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
    setDimensions({ width: 0, height: 0 });
    setDecodeError(null);

    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    if (!asset) {
      setDisplaySrc(null);
      return;
    }

    const ext = (asset.extension || '').toLowerCase();

    if (ext === '.tif' || ext === '.tiff' || ext === '.tga') {
      setDisplaySrc(null);
      setIsDecoding(true);
      let isMounted = true;

      (async () => {
        try {
          if (typeof window !== 'undefined') {
            window.log = console.log;
          }
          if (typeof globalThis !== 'undefined') {
            globalThis.log = console.log;
          }

          let arrayBuf = null;
          if (window.electronAPI?.readFileBuffer) {
            const buf = await window.electronAPI.readFileBuffer(asset.path);
            if (buf) {
              if (buf instanceof ArrayBuffer) {
                arrayBuf = buf;
              } else if (ArrayBuffer.isView(buf)) {
                arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
              } else if (buf.data) {
                arrayBuf = new Uint8Array(buf.data).buffer;
              } else {
                arrayBuf = new Uint8Array(buf).buffer;
              }
            }
          }

          if (!arrayBuf) {
            const url = window.electronAPI?.toAssetUrl ? window.electronAPI.toAssetUrl(asset.path) : asset.path;
            const res = await fetch(url);
            if (res.ok) {
              arrayBuf = await res.arrayBuffer();
            }
          }

          if (!arrayBuf) throw new Error('Could not read texture file buffer');

          let parsed = null;
          if (ext === '.tga') {
            const { TGALoader } = await import('three/addons/loaders/TGALoader.js');
            parsed = new TGALoader().parse(arrayBuf);
          } else {
            // TIFF format: attempt direct UTIF decode with IFD context first
            try {
              parsed = await decodeTiffToRGBA(arrayBuf);
            } catch (utifErr) {
              console.warn('Direct UTIF decode failed, falling back to TIFFLoader:', utifErr);
            }

            if (!parsed || !parsed.data) {
              const { TIFFLoader } = await import('three/addons/loaders/TIFFLoader.js');
              parsed = new TIFFLoader().parse(arrayBuf);
            }
          }

          if (parsed && parsed.data && isMounted) {
            const canvas = document.createElement('canvas');
            canvas.width = parsed.width;
            canvas.height = parsed.height;
            const ctx = canvas.getContext('2d');
            const imgData = ctx.createImageData(parsed.width, parsed.height);

            const totalPixels = parsed.width * parsed.height;
            if (parsed.data.length === totalPixels * 4) {
              imgData.data.set(parsed.data);
            } else if (parsed.data.length === totalPixels) {
              // Grayscale 1-channel (displacement, roughness, metallic, etc.)
              for (let i = 0; i < totalPixels; i++) {
                const v = parsed.data[i];
                imgData.data[i * 4] = v;
                imgData.data[i * 4 + 1] = v;
                imgData.data[i * 4 + 2] = v;
                imgData.data[i * 4 + 3] = 255;
              }
            } else if (parsed.data.length >= totalPixels * 3) {
              // 3-channel RGB
              for (let i = 0; i < totalPixels; i++) {
                imgData.data[i * 4] = parsed.data[i * 3];
                imgData.data[i * 4 + 1] = parsed.data[i * 3 + 1];
                imgData.data[i * 4 + 2] = parsed.data[i * 3 + 2];
                imgData.data[i * 4 + 3] = 255;
              }
            } else {
              imgData.data.set(parsed.data.subarray(0, imgData.data.length));
            }

            ctx.putImageData(imgData, 0, 0);

            canvas.toBlob((blob) => {
              if (!isMounted || !blob) return;
              const objectUrl = URL.createObjectURL(blob);
              blobUrlRef.current = objectUrl;
              setDisplaySrc(objectUrl);
              setDimensions({ width: parsed.width, height: parsed.height });
              setIsDecoding(false);
            }, 'image/png');
            return;
          } else {
            throw new Error('TIFF parsed texture data is empty');
          }
        } catch (e) {
          console.error('Failed to decode texture in viewer:', e);
          if (isMounted) {
            setDecodeError(e.message || 'Unable to decode texture');
            openFailed('image', e.message);
          }
        } finally {
          if (isMounted) setIsDecoding(false);
        }
      })();

      return () => {
        isMounted = false;
      };
    } else {
      const src = window.electronAPI?.toAssetUrl
        ? window.electronAPI.toAssetUrl(asset.path)
        : asset.path;
      setDisplaySrc(src);
      setIsDecoding(false);
    }
  }, [asset?.path]);

  // Clean up blob URL on component unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  // Keyboard navigation & Z Zoom Shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (floating && isQuickLookNavKey(e)) return; // the floating window's arrow keys move the grid selection
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      if (e.key === 'z' || e.key === 'Z') {
        isZPressedRef.current = true;
        setIsZActive(true);
      }

      if (isZPressedRef.current && e.key === '0') {
        e.preventDefault();
        fitToScreen();
        return;
      }

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        goToNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        goToPrev();
      } else if (e.key === '0' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        fitToScreen();
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === 'z' || e.key === 'Z') {
        isZPressedRef.current = false;
        setIsZActive(false);
        isDraggingZoomRef.current = false;
      }
    };

    const handleBlur = () => {
      isZPressedRef.current = false;
      setIsZActive(false);
      isDraggingZoomRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [currentIndex, imageAssets]);

  const goToNext = () => {
    if (currentIndex < imageAssets.length - 1) {
      onSelectAsset(imageAssets[currentIndex + 1]);
    } else if (imageAssets.length > 0) {
      onSelectAsset(imageAssets[0]); // loop to start
    }
  };

  const goToPrev = () => {
    if (currentIndex > 0) {
      onSelectAsset(imageAssets[currentIndex - 1]);
    } else if (imageAssets.length > 0) {
      onSelectAsset(imageAssets[imageAssets.length - 1]); // loop to end
    }
  };

  // Mouse wheel zoom
  const handleWheel = (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
    setScale((prevScale) => Math.min(25, Math.max(0.1, prevScale * zoomFactor)));
  };

  // Pan & Zoom dragging (Hold Z + Left-Click Drag Left/Right)
  const handleMouseDown = (e) => {
    if (e.button !== 0) return; // left click only

    const now = Date.now();
    const isQuickDoubleClick = (e.detail === 2) || (now - lastClickTimeRef.current < 400);
    lastClickTimeRef.current = now;

    // If holding Z: Zoom drag or double-click fit
    if (isZPressedRef.current) {
      if (isQuickDoubleClick) {
        e.preventDefault();
        fitToScreen();
        return;
      }
      e.preventDefault();
      isDraggingZoomRef.current = true;
      dragStartXRef.current = e.clientX;
      startScaleRef.current = scale;
      return;
    }

    if (isQuickDoubleClick) {
      if (!e.target.closest('.viewport-hud')) {
        e.preventDefault();
        fitToScreen();
        return;
      }
    }

    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e) => {
    if (isDraggingZoomRef.current) {
      e.preventDefault();
      const deltaX = e.clientX - dragStartXRef.current;
      // Drag Right (deltaX > 0) zooms IN, Drag Left (deltaX < 0) zooms OUT
      const newScale = Math.min(25, Math.max(0.05, startScaleRef.current * Math.exp(deltaX * 0.007)));
      setScale(parseFloat(newScale.toFixed(3)));
      return;
    }

    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    isDraggingZoomRef.current = false;
    setIsDragging(false);
  };

  const fitToScreen = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
  };

  const setActualSize = () => {
    setScale(2);
    setPosition({ x: 0, y: 0 });
  };

  const rotate = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleImageLoad = (e) => {
    opened('image', asset?.path);
    setDimensions({
      width: e.target.naturalWidth,
      height: e.target.naturalHeight
    });
  };

  const handleExportPng = async () => {
    if (!displaySrc) return;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || dimensions.width || 1920;
        canvas.height = img.naturalHeight || dimensions.height || 1080;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        const baseName = asset?.name ? asset.name.replace(/\.[^/.]+$/, '') : 'image';
        const defaultFilename = `${baseName}_export.png`;

        if (window.electronAPI?.saveImageFileDialog) {
          const res = await window.electronAPI.saveImageFileDialog(defaultFilename, dataUrl);
          if (res && res.success) {
            setSnapshotFeedback(true);
            setTimeout(() => setSnapshotFeedback(false), 2000);
          }
        } else {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = defaultFilename;
          a.click();
          setSnapshotFeedback(true);
          setTimeout(() => setSnapshotFeedback(false), 2000);
        }
      };
      img.src = displaySrc;
    } catch (err) {
      console.error('Failed to export image:', err);
    }
  };

  if (!asset) return null;

  return (
    <div
      ref={containerRef}
      className="viewport-wrapper"
      style={{
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        overflow: 'hidden',
        cursor: isZActive || isDraggingZoomRef.current
          ? 'ew-resize'
          : isDragging
          ? 'grabbing'
          : 'grab'
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDoubleClick={(e) => {
        if (!e.target.closest('.viewport-hud')) {
          e.preventDefault();
          fitToScreen();
        }
      }}
    >
      {/* Floating Zoom HUD when holding Z or dragging zoom */}
      {(isZActive || isDraggingZoomRef.current) && (
        <div
          style={{
            position: 'absolute',
            top: 64,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(12, 12, 12, 0.94)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgb(var(--acc-rgb) / 0.4)',
            borderRadius: 8,
            padding: '8px 18px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            zIndex: 50,
            pointerEvents: 'auto',
            cursor: 'pointer',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.8)'
          }}
          onClick={(e) => {
            e.stopPropagation();
            fitToScreen();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            fitToScreen();
          }}
          title="Click or Double-Click to Reset Zoom (0)"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ZoomIn size={15} color="var(--acc-text)" />
            <span style={{ fontSize: 13, fontWeight: 700, color: '#ffffff', fontFamily: 'var(--font-mono)' }}>
              Zoom: {Math.round(scale * 100)}%
            </span>
            <span style={{ fontSize: 11, color: '#aaaaaa' }}>
              ({scale.toFixed(2)}×)
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                fitToScreen();
              }}
              style={{
                background: 'rgb(var(--acc-rgb) / 0.2)',
                border: '1px solid var(--acc-text)',
                borderRadius: 4,
                color: 'var(--acc-text)',
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 8px',
                cursor: 'pointer',
                marginLeft: 4
              }}
              title="Reset Zoom to 100% (Fit)"
            >
              Reset (0)
            </button>
          </div>
          <div style={{ fontSize: 10, color: '#888888', letterSpacing: '0.02em' }}>
            Hold Z + Drag Left/Right • Double-Click Canvas, Badge or Press 0 to Reset
          </div>
        </div>
      )}

      <BurnIns asset={asset} size={dimensions} floating={floating} />

      {/* Top Floating Controls Toolbar */}
      <div className="viewport-hud">
        <button className="hud-btn" onClick={() => setScale((s) => Math.min(25, s * 1.25))} title="Zoom In (+)">
          <ZoomIn size={13} />
          <span className="hud-label">Zoom In</span>
        </button>
        <button className="hud-btn" onClick={() => setScale((s) => Math.max(0.1, s * 0.8))} title="Zoom Out (-)">
          <ZoomOut size={13} />
          <span className="hud-label">Zoom Out</span>
        </button>
        <button className="hud-btn" onClick={fitToScreen} title="Fit to Screen (Ctrl+0)">
          <Maximize2 size={13} />
          <span className="hud-label">Fit</span>
        </button>
        <button className="hud-btn" onClick={setActualSize} title="100% Actual Pixels">
          <span>1:1</span>
        </button>
        <button className="hud-btn" onClick={rotate} title="Rotate 90° Clockwise">
          <RotateCw size={13} />
          <span className="hud-label">Rotate</span>
        </button>

        <div className="hud-divider" />

        <button
          className={`hud-btn ${snapshotFeedback ? 'active' : ''}`}
          onClick={handleExportPng}
          disabled={!displaySrc}
          title="Export as PNG"
        >
          {snapshotFeedback ? <Check size={13} color="#22c55e" /> : <Camera size={13} />}
          <span className="hud-label">{snapshotFeedback ? 'Saved!' : 'Export PNG'}</span>
        </button>

        <button className="hud-btn" onClick={() => onRevealInExplorer(asset.path)} title="Reveal in Windows Explorer">
          <ExternalLink size={13} />
          <span className="hud-label">Explorer</span>
        </button>

        {onClose && (
          <button className="hud-btn" onClick={onClose} style={{ marginLeft: 4 }} title="Close View (Esc)">
            ✕
          </button>
        )}
      </div>

      {/* Main Image Display */}
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isDragging ? 'grabbing' : 'grab'
        }}
      >
        {isDecoding && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <div
              className="spin-icon"
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: '3px solid rgba(255, 255, 255, 0.2)',
                borderTopColor: '#ffffff'
              }}
            />
            <span style={{ fontSize: 13, color: '#e0e0e0', fontFamily: 'var(--font-mono)' }}>
              Decoding High-Res Texture ({asset.name})...
            </span>
          </div>
        )}

        {decodeError && !isDecoding && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              padding: 24,
              background: 'rgba(25, 25, 25, 0.95)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: 8,
              maxWidth: 420,
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600, color: '#ff6b6b' }}>
              Texture Preview Unavailable
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {decodeError}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                className="hud-btn"
                onClick={() => onRevealInExplorer(asset.path)}
                style={{ padding: '6px 14px' }}
              >
                Reveal in Explorer
              </button>
              {window.electronAPI?.openExternal && (
                <button
                  className="hud-btn"
                  onClick={() => window.electronAPI.openExternal(asset.path)}
                  style={{ padding: '6px 14px' }}
                >
                  Open in Default App
                </button>
              )}
            </div>
          </div>
        )}

        {!isDecoding && !decodeError && displaySrc && (
          <img
            src={displaySrc}
            alt={asset.name}
            onLoad={handleImageLoad}
            style={{
              maxWidth: '90%',
              maxHeight: '90%',
              objectFit: 'contain',
              transform: `translate(${position.x}px, ${position.y}px) scale(${scale}) rotate(${rotation}deg)`,
              transition: isDragging ? 'none' : 'transform 0.1s ease-out',
              pointerEvents: 'none',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.8)'
            }}
            draggable={false}
          />
        )}
      </div>

      {/* Previous / Next Floating Arrows */}
      {imageAssets.length > 1 && (
        <>
          <button
            className="icon-btn"
            style={{
              position: 'absolute',
              left: 16,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(20, 20, 20, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              backdropFilter: 'blur(8px)',
              zIndex: 15
            }}
            onClick={(e) => {
              e.stopPropagation();
              goToPrev();
            }}
            title="Previous Asset (Left Arrow)"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            className="icon-btn"
            style={{
              position: 'absolute',
              right: 16,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(20, 20, 20, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              backdropFilter: 'blur(8px)',
              zIndex: 15
            }}
            onClick={(e) => {
              e.stopPropagation();
              goToNext();
            }}
            title="Next Asset (Right Arrow)"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}

      {/* Image Info HUD Overlay */}
      <div className="viewport-stats-overlay">
        <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: 2 }}>
          {asset.name}
        </div>
        {dimensions.width > 0 && (
          <div className="stat-row">
            <span>Dimensions:</span>
            <span className="stat-value">
              {dimensions.width} × {dimensions.height}
            </span>
          </div>
        )}
        <div className="stat-row">
          <span>File Size:</span>
          <span className="stat-value">{formatBytes(asset.size)}</span>
        </div>
        <div className="stat-row">
          <span>Zoom:</span>
          <span className="stat-value">{Math.round(scale * 100)}%</span>
        </div>
        {imageAssets.length > 1 && (
          <div className="stat-row">
            <span>Asset:</span>
            <span className="stat-value">
              {currentIndex + 1} of {imageAssets.length}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
