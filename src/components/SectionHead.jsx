import { Link } from 'react-router-dom'

export default function SectionHead({ kicker, title, to, linkLabel }) {
  return (
    <div className="section-head">
      <div>
        {kicker ? <p className="kicker">{kicker}</p> : null}
        <h2>{title}</h2>
      </div>
      {to ? <Link className="view-all" to={to}>{linkLabel}</Link> : null}
    </div>
  )
}
