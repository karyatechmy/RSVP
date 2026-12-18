import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import Icon from './Icon';

export default function QrCameraScanner({ onScan, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    let active = true;
    let stream = null;
    let rafId = 0;

    function stopCamera() {
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    }

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Pelayar ini tidak menyokong akses kamera. Sila guna input manual.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (!active) {
          stopCamera();
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const tick = () => {
          if (!active) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code && code.data) {
              stopCamera();
              onScan(code.data);
              return;
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (active) {
          setCameraError(
            'Akses kamera ditolak atau tiada kamera ditemui. Sila benarkan kamera atau guna input manual.'
          );
        }
      }
    }

    startCamera();
    return () => {
      active = false;
      stopCamera();
    };
  }, [onScan]);

  return (
    <div className="mb-3">
      {cameraError ? (
        <div className="alert alert-warning py-2 small mb-2">{cameraError}</div>
      ) : (
        <div className="position-relative mb-2">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-100 rounded border bg-dark"
            style={{ maxHeight: 240, objectFit: 'cover' }}
          />
          <canvas ref={canvasRef} className="d-none" />
        </div>
      )}
      <button type="button" onClick={onClose} className="btn btn-outline-secondary btn-sm w-100">
        <Icon name="x-circle" className="me-1" />
        Tutup Kamera
      </button>
    </div>
  );
}
