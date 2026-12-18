import { useEffect, useRef, useState } from 'react';
import { config } from '../lib/config';
import { decodeJwtPayload } from '../lib/calendar';
import Icon from './Icon';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gsiLoadPromise = null;

function loadGsiScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GSI_SCRIPT_SRC}"]`);
    const script = existing || document.createElement('script');

    function onLoad() {
      if (window.google?.accounts?.id) {
        resolve();
      } else {
        gsiLoadPromise = null;
        reject(new Error('Google Identity Services unavailable'));
      }
    }

    function onError() {
      gsiLoadPromise = null;
      reject(new Error('Failed to load Google Sign-In script'));
    }

    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });

    if (!existing) {
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });

  return gsiLoadPromise;
}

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

    loadGsiScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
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
      })
      .catch(() => {
        if (!cancelled) {
          setError('Skrip Google Sign-In gagal dimuatkan. Sila semak sambungan internet atau ad blocker.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [onSuccess, text, width]);

  if (error) {
    return (
      <div className="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 small mb-0">
        <Icon name="exclamation-triangle-fill" />
        <span>{error}</span>
      </div>
    );
  }

  return <div ref={containerRef} className="d-inline-flex align-items-center" style={{ minHeight: 44 }} />;
}
