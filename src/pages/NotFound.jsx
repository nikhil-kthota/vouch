import { Link } from 'react-router-dom';
import { Logo } from '../components/ui/Logo.jsx';

export default function NotFound({ inApp = false }) {
  const body = (
    <div className="py-24 text-center">
      <div className="label mb-4">Error 404</div>
      <h1 className="text-[64px] sm:text-[96px] leading-none">Not on file.</h1>
      <p className="mt-4 text-grape/75">This page doesn’t exist, or the invoice was deleted.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to={inApp ? '/app' : '/'} className="btn btn-primary">Go back</Link>
        <Link to="/app/invoices" className="btn btn-secondary">All invoices</Link>
      </div>
    </div>
  );
  if (inApp) return body;
  return (
    <div className="min-h-screen mx-auto max-w-page px-4 sm:px-8 py-6">
      <Logo />
      {body}
    </div>
  );
}
