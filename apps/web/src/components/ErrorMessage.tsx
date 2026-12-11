interface ErrorMessageProps {
  message: string;
}

export function ErrorMessage({ message }: ErrorMessageProps) {
  return <p style={{ color: 'var(--danger)' }}>Erro: {message}</p>;
}
