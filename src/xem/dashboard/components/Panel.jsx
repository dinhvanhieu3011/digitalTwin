/** Khung panel theo mẫu: nền mờ, bo 12, padding 14/16. `tieuDe` có thì vẽ dòng tiêu đề (+ `phu` nhỏ). */
export default function Panel({ tieuDe, phu, className = '', style, children }) {
  return (
    <section className={`db-panel${className ? ` ${className}` : ''}`} style={style} aria-label={tieuDe}>
      {tieuDe ? (
        <div className="db-panel__dau">
          <span className="db-panel__td">{tieuDe}</span>
          {phu ? <span className="db-panel__phu">{phu}</span> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
