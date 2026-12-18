import { useEffect, useState } from 'react';
import {
  adminGenerateExportApiKey,
  adminGetExportApiKeys,
  adminRevokeExportApiKey,
} from '../lib/api';
import { config } from '../lib/config';
import Icon from './Icon';

export default function ApiGuidePanel({ idToken }) {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revokingHash, setRevokingHash] = useState('');
  const [newRawKey, setNewRawKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [copiedGuide, setCopiedGuide] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const baseUrl = config.apiBaseUrl || '<APPS_SCRIPT_WEB_APP_URL>';
  const activeSampleKey = newRawKey || '<API_KEY>';
  const curlCommand = `curl -fsSL "${baseUrl}?action=publicRsvp&api_key=${activeSampleKey}" -o rsvp-public.json`;
  const curlEventCommand = `curl -fsSL "${baseUrl}?action=publicRsvp&eventId=CONTOH_EVENT_ID&api_key=${activeSampleKey}"`;

  const shareableGuideText = `PANDUAN API EKSPORT RSVP (READ-ONLY)
======================================
1. Endpoint (GET):
   ${baseUrl}?action=publicRsvp&api_key=${activeSampleKey}

   * Pilihan tapisan acara tertentu:
   ${baseUrl}?action=publicRsvp&eventId=<EVENT_ID>&api_key=${activeSampleKey}

2. Had Kadar (WAJIB):
   - Maksimum 1 request setiap 1 jam (3600 saat) bagi setiap API key.
   - Maksimum 24 request sehari bagi setiap API key.
   - Sila simpan (cache) hasil JSON ke storan anda sendiri (cth: fail rsvp-public.json, GitHub Actions cron setiap 1 jam, atau localStorage/pangkalan data).

3. Contoh cURL (Simpan ke JSON):
   ${curlCommand}

4. Medan Data Dipulangkan (Selamat untuk Paparan Awam):
   - updated_at
   - summary: { total, confirmed, maybe, not_going }
   - events: [{ id, status, nama_event, nama_lokasi, pin_lokasi, tarikh, masa, kehadiran, ringkasan, banner, link_rsvp, speakers }]
   - attendees: [{ event_id, attendee_name, organization, rsvp_status, updated_at }]
   (Nota: Emel, no. telefon, IC & nota peribadi TIDAK didedahkan.)`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminGetExportApiKeys(idToken)
      .then((res) => {
        if (!active) return;
        setKeys(res.keys || []);
      })
      .catch((err) => {
        if (!active) return;
        setFeedback({ type: 'danger', message: err.message || 'Gagal memuatkan senarai API Key.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [idToken]);

  async function handleGenerateKey() {
    setGenerating(true);
    setFeedback({ type: '', message: '' });
    setCopiedKey(false);
    try {
      const res = await adminGenerateExportApiKey(idToken);
      setKeys(res.keys || []);
      setNewRawKey(res.rawKey || '');
      setFeedback({
        type: 'success',
        message: 'API Key baharu berjaya dijana. Sila salin dan simpan key ini sekarang.',
      });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal menjana API Key.' });
    } finally {
      setGenerating(false);
    }
  }

  async function handleRevokeKey(keyHash, masked) {
    if (!window.confirm(`Batalkan API Key ${masked}? Pihak luar yang menggunakan key ini tidak lagi boleh mengakses API.`)) {
      return;
    }
    setRevokingHash(keyHash);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminRevokeExportApiKey(idToken, keyHash);
      setKeys(res.keys || []);
      setFeedback({ type: 'warning', message: `API Key ${masked} telah dibatalkan.` });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal membatalkan API Key.' });
    } finally {
      setRevokingHash('');
    }
  }

  function copyText(text, setter) {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2500);
  }

  return (
    <div className="row g-3">
      {/* Left: API Key Manager (SUPER_ADMIN Only) */}
      <div className="col-lg-5">
        <div className="card card-warning card-outline h-100">
          <div className="card-header d-flex align-items-center justify-content-between">
            <h3 className="card-title mb-0">
              <Icon name="key-fill" className="me-2" />
              Pengurusan API Key Eksport
            </h3>
            <span className="badge text-bg-danger">SUPER_ADMIN Sahaja</span>
          </div>
          <div className="card-body">
            <p className="small text-body-secondary">
              Jana API Key unik untuk diberikan kepada laman statik atau rakan kongsi luar bagi membaca
              data RSVP (read-only, tanpa maklumat peribadi).
            </p>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateKey}
              className="btn btn-primary w-100 mb-3"
            >
              {generating ? (
                <span className="spinner-border spinner-border-sm me-2"></span>
              ) : (
                <Icon name="plus-circle" className="me-2" />
              )}
              Jana API Key Baharu
            </button>

            {feedback.message && (
              <div className={`alert alert-${feedback.type} py-2 small mb-3`}>{feedback.message}</div>
            )}

            {newRawKey && (
              <div className="alert alert-success small mb-3">
                <div className="fw-bold mb-1">
                  <Icon name="shield-check" className="me-1" />
                  API Key Baharu (Dipaparkan Sekali Sahaja):
                </div>
                <div className="input-group input-group-sm mb-1">
                  <input
                    type="text"
                    readOnly
                    className="form-control font-monospace bg-white"
                    value={newRawKey}
                  />
                  <button
                    type="button"
                    onClick={() => copyText(newRawKey, setCopiedKey)}
                    className="btn btn-success"
                  >
                    {copiedKey ? 'Disalin!' : 'Salin'}
                  </button>
                </div>
                <div className="text-body-secondary" style={{ fontSize: 11 }}>
                  Key ini dimasukkan secara automatik ke dalam contoh panduan di sebelah kanan.
                </div>
              </div>
            )}

            <h6 className="fw-bold small text-uppercase text-body-secondary mb-2">
              Senarai Key Aktif ({keys.length})
            </h6>
            {loading ? (
              <div className="text-center py-3 small text-body-secondary">
                <span className="spinner-border spinner-border-sm me-2"></span>
                Memuatkan senarai key...
              </div>
            ) : keys.length === 0 ? (
              <div className="border rounded p-3 text-center small text-body-secondary bg-body-tertiary">
                Tiada API Key aktif. Klik <strong>Jana API Key Baharu</strong> di atas.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>API Key (Bertopeng)</th>
                      <th className="text-end">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keys.map((k) => (
                      <tr key={k.key_hash}>
                        <td className="font-monospace">{k.masked_key}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            disabled={revokingHash === k.key_hash}
                            onClick={() => handleRevokeKey(k.key_hash, k.masked_key)}
                            className="btn btn-outline-danger btn-sm py-0 px-2"
                          >
                            {revokingHash === k.key_hash ? (
                              <span className="spinner-border spinner-border-sm"></span>
                            ) : (
                              <>
                                <Icon name="x-circle" className="me-1" />Batalkan
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Shareable Usage Guide (Admin-Only View) */}
      <div className="col-lg-7">
        <div className="card card-info card-outline h-100">
          <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h3 className="card-title mb-0">
              <Icon name="book-half" className="me-2" />
              Panduan Penggunaan API (Untuk Dikongsi)
            </h3>
            <button
              type="button"
              onClick={() => copyText(shareableGuideText, setCopiedGuide)}
              className="btn btn-outline-primary btn-sm ms-auto"
            >
              <Icon name="clipboard" className="me-1" />
              {copiedGuide ? 'Panduan Disalin!' : 'Salin Panduan Lengkap'}
            </button>
          </div>
          <div className="card-body small">
            <div className="alert alert-warning py-2 mb-3">
              <Icon name="exclamation-triangle-fill" className="me-1" />
              <strong>Had Kadar (Rate Limit):</strong> Setiap API Key hanya dibenarkan{' '}
              <strong>1 request setiap 1 jam</strong> dan maksimum <strong>24 request sehari</strong>.
              Pengguna API perlu menyimpan hasil JSON ke storan sendiri (cth: fail{' '}
              <code>rsvp-public.json</code>, GitHub Actions cron, atau pangkalan data).
            </div>

            <div className="mb-3">
              <div className="fw-bold mb-1">1. Endpoint Read-Only (GET)</div>
              <pre className="bg-dark text-light p-2 rounded mb-1 font-monospace" style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
{`${baseUrl}?action=publicRsvp&api_key=${activeSampleKey}`}
              </pre>
              <div className="text-body-secondary">
                Tambah <code>&amp;eventId=ID_ACARA</code> jika mahu menapis satu acara sahaja.
              </div>
            </div>

            <div className="mb-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="fw-bold">2. Contoh cURL (Simpan Terus ke Fail JSON)</span>
                <button
                  type="button"
                  onClick={() => copyText(curlCommand, setCopiedCurl)}
                  className="btn btn-outline-secondary btn-sm py-0 px-2"
                >
                  {copiedCurl ? 'Disalin!' : 'Salin cURL'}
                </button>
              </div>
              <pre className="bg-dark text-light p-2 rounded mb-2 font-monospace" style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
{curlCommand}
              </pre>
              <div className="text-body-secondary mb-1">Tapis ikut acara:</div>
              <pre className="bg-light border p-2 rounded mb-0 font-monospace" style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
{curlEventCommand}
              </pre>
            </div>

            <div className="mb-3">
              <div className="fw-bold mb-1">3. Contoh Output JSON &amp; Whitelist Privasi</div>
              <pre className="bg-light border p-2 rounded mb-2 font-monospace" style={{ fontSize: 12 }}>
{`{
  "ok": true,
  "updated_at": "2026-12-17T04:30:00.000Z",
  "summary": { "total": 53, "confirmed": 40, "maybe": 8, "not_going": 5 },
  "events": [
    {
      "id": "seminar-ai-2026",
      "status": "active",
      "nama_event": "Seminar AI Malaysia 2026",
      "nama_lokasi": "Kompleks Yayasan Pahang, Kuantan",
      "pin_lokasi": "https://maps.google.com/?q=Kompleks+Yayasan+Pahang,Kuantan",
      "tarikh": "2026-12-20",
      "masa": "09:00 - 17:00",
      "kehadiran": "40 Hadir / 100 maks",
      "ringkasan": "Seminar pembangunan AI dan aplikasi web moden.",
      "banner": "https://example.com/banner.jpg",
      "link_rsvp": "https://karyatechmy.github.io/RSVP/#/event/seminar-ai-2026",
      "speakers": [
        {
          "speaker_id": "aiman-hakim-1234",
          "name": "Aiman Hakim",
          "title": "Panel - Business Strategist",
          "image_url": "https://example.com/aiman.jpg"
        }
      ]
    }
  ],
  "attendees": [
    {
      "event_id": "seminar-ai-2026",
      "attendee_name": "Nur Afiqah",
      "organization": "TechCorp Sdn Bhd",
      "rsvp_status": "confirmed",
      "updated_at": "2026-12-16T09:15:00.000Z"
    }
  ]
}`}
              </pre>
              <div className="text-body-secondary">
                <Icon name="lock-fill" className="text-success me-1" />
                <strong>Privasi Terjamin:</strong> Emel, no. telefon, nombor IC, dan nota peribadi tidak pernah dipulangkan. Cache pelayan ditetapkan selama 5 minit. Key salah memulangkan <code>status: 401</code>; melebihi had memulangkan <code>status: 429</code>.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
