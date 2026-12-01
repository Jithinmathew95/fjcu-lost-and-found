export default function PageCard({ title, children }) {
  return (
    <section className="card">
      <h1 className="card-title">{title}</h1>
      <div className="card-body">{children}</div>
    </section>
  )
}
