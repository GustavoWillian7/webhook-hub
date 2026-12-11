interface EmptyStateProps {
  message: string;
}

export function EmptyState({ message }: EmptyStateProps) {
  return <p style={{ color: 'var(--muted)' }}>{message}</p>;
}
