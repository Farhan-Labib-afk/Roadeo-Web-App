import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';

export function VerifyStudent() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    const token = params.get('token');
    if (!token) {
      Promise.resolve().then(() => setStatus('error'));
      return;
    }

    fetch(`/api/student/verify-confirm?token=${token}`)
      .then((r) => r.ok ? setStatus('success') : setStatus('error'))
      .catch(() => setStatus('error'));
  }, [params]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4EFE8]">
      <div className="rounded-2xl bg-white p-10 text-center shadow-lg">
        {status === 'loading' && <p>Verifying...</p>}
        {status === 'success' && (
          <>
            <p className="text-lg font-semibold text-green-700">✓ Student status verified!</p>
            <p className="mt-1 text-sm text-gray-500">You now receive 10% off all bookings.</p>
            <button onClick={() => navigate('/rentee/dashboard')} className="mt-4 rounded-full bg-[#D85C2F] px-6 py-2 text-sm font-semibold text-white">
              Go to Dashboard
            </button>
          </>
        )}
        {status === 'error' && (
          <>
            <p className="text-lg font-semibold text-red-600">Link invalid or expired</p>
            <p className="mt-1 text-sm text-gray-500">Request a new verification email from your profile.</p>
          </>
        )}
      </div>
    </div>
  );
}