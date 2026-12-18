import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import Icon from './Icon';

function ChartCanvas({ type, data, options, height = 260 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const chart = new Chart(canvasRef.current, {
      type,
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...options,
      },
    });
    return () => {
      chart.destroy();
    };
  }, [type, data, options]);

  return (
    <div style={{ position: 'relative', height }}>
      <canvas ref={canvasRef} />
    </div>
  );
}

export default function AnalyticsCharts({ analytics }) {
  const summary = analytics?.summary || {};
  const dailyTrend = analytics?.dailyTrend || [];
  const eventBreakdown = (analytics?.eventBreakdown || []).slice(0, 8);
  const authBreakdown = analytics?.authBreakdown || { googleSso: 0, emailGuest: 0 };
  const multiDist = analytics?.multiEventDistribution || { one: 0, two: 0, threePlus: 0 };

  const trendChartData = {
    labels: dailyTrend.map((d) => d.date),
    datasets: [
      {
        label: 'Hadir (Going)',
        data: dailyTrend.map((d) => d.going),
        borderColor: '#198754',
        backgroundColor: 'rgba(25, 135, 84, 0.15)',
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Mungkin (Maybe)',
        data: dailyTrend.map((d) => d.maybe),
        borderColor: '#ffc107',
        backgroundColor: 'rgba(255, 193, 7, 0.12)',
        tension: 0.3,
        fill: false,
      },
      {
        label: 'Tidak Hadir',
        data: dailyTrend.map((d) => d.notGoing),
        borderColor: '#6c757d',
        backgroundColor: 'rgba(108, 117, 125, 0.12)',
        tension: 0.3,
        fill: false,
      },
    ],
  };

  const statusChartData = {
    labels: ['Hadir (Going)', 'Mungkin (Maybe)', 'Tidak Hadir'],
    datasets: [
      {
        data: [summary.totalGoing || 0, summary.totalMaybe || 0, summary.totalNotGoing || 0],
        backgroundColor: ['#198754', '#ffc107', '#6c757d'],
      },
    ],
  };

  const eventChartData = {
    labels: eventBreakdown.map((e) =>
      e.event_name.length > 22 ? `${e.event_name.slice(0, 22)}…` : e.event_name
    ),
    datasets: [
      {
        label: 'Hadir',
        data: eventBreakdown.map((e) => e.going),
        backgroundColor: '#198754',
      },
      {
        label: 'Mungkin',
        data: eventBreakdown.map((e) => e.maybe),
        backgroundColor: '#ffc107',
      },
      {
        label: 'Tidak Hadir',
        data: eventBreakdown.map((e) => e.notGoing),
        backgroundColor: '#6c757d',
      },
    ],
  };

  const multiEventData = {
    labels: ['1 Acara', '2 Acara', '3+ Acara'],
    datasets: [
      {
        label: 'Bilangan Peserta Unik',
        data: [multiDist.one || 0, multiDist.two || 0, multiDist.threePlus || 0],
        backgroundColor: ['#0d6efd', '#0dcaf0', '#6610f2'],
      },
    ],
  };

  const authChartData = {
    labels: ['Google SSO', 'Emel Tetamu'],
    datasets: [
      {
        data: [authBreakdown.googleSso || 0, authBreakdown.emailGuest || 0],
        backgroundColor: ['#0d6efd', '#20c997'],
      },
    ],
  };

  return (
    <div className="row g-3">
      {/* Daily RSVP Trend */}
      <div className="col-lg-8">
        <div className="card card-primary card-outline h-100">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="graph-up-arrow" className="me-2" />
              Trend Pendaftaran RSVP Harian
            </h3>
          </div>
          <div className="card-body">
            {dailyTrend.length === 0 ? (
              <div className="text-center text-body-secondary py-5 small">
                Tiada data trend harian buat masa ini.
              </div>
            ) : (
              <ChartCanvas
                type="line"
                data={trendChartData}
                options={{
                  plugins: { legend: { position: 'top' } },
                  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* RSVP Status Breakdown */}
      <div className="col-lg-4">
        <div className="card card-success card-outline h-100">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="pie-chart" className="me-2" />
              Pecahan Status RSVP
            </h3>
          </div>
          <div className="card-body">
            {(summary.totalRsvps || 0) === 0 ? (
              <div className="text-center text-body-secondary py-5 small">
                Tiada respons RSVP direkodkan.
              </div>
            ) : (
              <ChartCanvas
                type="doughnut"
                data={statusChartData}
                options={{ plugins: { legend: { position: 'bottom' } } }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Event Comparison Bar Chart */}
      <div className="col-lg-6">
        <div className="card card-info card-outline h-100">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="bar-chart-line" className="me-2" />
              Perbandingan RSVP Mengikut Acara
            </h3>
          </div>
          <div className="card-body">
            {eventBreakdown.length === 0 ? (
              <div className="text-center text-body-secondary py-5 small">
                Tiada acara untuk dibandingkan.
              </div>
            ) : (
              <ChartCanvas
                type="bar"
                data={eventChartData}
                options={{
                  plugins: { legend: { position: 'top' } },
                  scales: {
                    x: { stacked: true },
                    y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
                  },
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Multi-Event Participation Distribution */}
      <div className="col-lg-3">
        <div className="card card-warning card-outline h-100">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="layers" className="me-2" />
              Penyertaan Pelbagai Acara
            </h3>
          </div>
          <div className="card-body">
            {(summary.uniqueParticipants || 0) === 0 ? (
              <div className="text-center text-body-secondary py-5 small">
                Tiada peserta unik lagi.
              </div>
            ) : (
              <ChartCanvas
                type="bar"
                data={multiEventData}
                options={{
                  plugins: { legend: { display: false } },
                  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Auth Method Breakdown */}
      <div className="col-lg-3">
        <div className="card card-secondary card-outline h-100">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="shield-check" className="me-2" />
              Kaedah Log Masuk
            </h3>
          </div>
          <div className="card-body">
            {(summary.totalRsvps || 0) === 0 ? (
              <div className="text-center text-body-secondary py-5 small">
                Tiada data kaedah log masuk.
              </div>
            ) : (
              <ChartCanvas
                type="doughnut"
                data={authChartData}
                options={{ plugins: { legend: { position: 'bottom' } } }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
