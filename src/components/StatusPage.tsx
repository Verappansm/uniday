interface StatusPageProps {
  code?: string;
  title: string;
  message: string;
  children?: React.ReactNode;
}

export default function StatusPage({ code, title, message, children }: StatusPageProps) {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'var(--bg-primary)',
      }}
    >
      <div className="glass-card fade-in" style={{ padding: '40px', textAlign: 'center', width: '100%', maxWidth: '440px' }}>
        {code && (
          <p style={{ fontSize: '3.5rem', fontWeight: 900, lineHeight: 1, marginBottom: '16px', letterSpacing: '-0.03em' }}>
            {code}
          </p>
        )}
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '8px' }}>{title}</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '24px' }}>{message}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>{children}</div>
      </div>
    </main>
  );
}
