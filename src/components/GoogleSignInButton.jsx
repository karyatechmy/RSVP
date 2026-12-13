import { useEffect, useRef, useState } from 'react';
import { config } from '../lib/config';
import { decodeJwtPayload } from '../lib/calendar';
import { AlertCircle } from 'lucide-react';

/**
 * Renders the official Google Identity Services Sign-In button.
 * Emits `(credentialJwt, decodedProfile)` when the user completes sign-in.
 */
export default function GoogleSignInButton({ onSuccess, text = 'continue_with', width = 280 }) {
  const containerRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!config.googleClientId) {
      setError('Google Client ID is not configured (VITE_GOOGLE_CLIENT_ID).');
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
        setError('Unable to load Google Sign-In script. Check your network or ad blocker.');
      }
    }

    tryInit();
    return () => {
      cancelled = true;
    };
  }, [onSuccess, text, width]);

  if (error) {
    return (
      <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  return <div ref={containerRef} className="inline-flex min-h-[44px] items-center" />;
}
