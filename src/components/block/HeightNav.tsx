import { Link } from 'react-router-dom';

interface HeightNavProps {
  previousHeight: string | null;
  nextHeight: string | null;
  latestHeight: string | null;
}

export default function HeightNav({ previousHeight, nextHeight, latestHeight }: HeightNavProps) {
  return (
    <div className="height-nav">
      {previousHeight === null ? (
        <span className="height-nav__disabled">← Previous height</span>
      ) : (
        <Link className="btn btn-secondary" to={`/height/${previousHeight}`}>← Height #{previousHeight}</Link>
      )}
      {latestHeight !== null && (
        <Link className="height-nav__latest" to={`/height/${latestHeight}`}>Latest #{latestHeight}</Link>
      )}
      {nextHeight === null ? (
        <span className="height-nav__disabled">Next height →</span>
      ) : (
        <Link className="btn btn-secondary" to={`/height/${nextHeight}`}>Height #{nextHeight} →</Link>
      )}
    </div>
  );
}
