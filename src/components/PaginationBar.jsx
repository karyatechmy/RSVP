export default function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    pages.push(p);
  }

  return (
    <div className="card-footer bg-white d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3">
      <small className="text-body-secondary">
        Memaparkan {startIdx}–{endIdx} daripada {totalItems} rekod
      </small>
      <nav aria-label="Navigasi halaman">
        <ul className="pagination pagination-sm mb-0">
          <li className={`page-item ${safePage === 1 ? 'disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              onClick={() => onPageChange(safePage - 1)}
              disabled={safePage === 1}
            >
              &laquo;
            </button>
          </li>
          {pages.map((p) => (
            <li key={p} className={`page-item ${p === safePage ? 'active' : ''}`}>
              <button
                type="button"
                className="page-link"
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            </li>
          ))}
          <li className={`page-item ${safePage === totalPages ? 'disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              onClick={() => onPageChange(safePage + 1)}
              disabled={safePage === totalPages}
            >
              &raquo;
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
