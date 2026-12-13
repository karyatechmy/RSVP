import { useEffect, useRef, useState } from 'react';
import { config } from '../lib/config';
import { decodeJwtPayload } from '../lib/calendar';

/**
 * Renders the official Google Identity Services Sign-In button.
 * Emits `(credentialJwt, decodedProfile)` when the user completes sign-in.
 */
export default function GoogleSignInButton({ onSuccess, text = 'continue_with', width = 280 }) {
  const containerRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!config.googleClientId) {
      setError('Google Client ID belum dikonfigurasi (VITE_GOOGLE_CLIENT_ID).');
      return;
    }

    let cancelled = false;
    let attempts = 0;

    function tryInit() {
      if (cancelled) return;
      if (window.google?.accounts?.id && containerRef.current) {
        window.google.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: (response) => {
            if (response?.credential) {
              const profile = decodeJwtPayload(response.credential);
              onSuccess(response.credential, profile);
            }
          },
        });
        containerRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width,
        });
        setError('');
        return;
      }

      attempts += 1;
      if (attempts < 30) {
        setTimeout(tryInit, 150);
      } else {
        setError('Skrip Google Sign-In gagal dimuatkan. Sila semak sambungan internet atau ad blocker.');
      }
    }

    tryInit();
    return () => {
      cancelled = true;
    };
  }, [onSuccess, text, width]);

  if (error) {
    return (
      <div className="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 small mb-0">
        <i className="bi bi-exclamation-triangle-fill"></i>
        <span>{error}</span>
      </div>
    );
  }

  return <div ref={containerRef} className="d-inline-flex align-items-center" style={{ minHeight: 44 }} />;
}
