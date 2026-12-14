export interface EventSummary {
  id: string;
  sourceId: string;
  externalId: string;
  type: string;
  receivedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    nextCursor?: string;
    hasMore: boolean;
  };
}

export interface Delivery {
  id: string;
  eventId: string;
  destinationId: string;
  destination: {
    id: string;
    name: string;
    url: string;
  };
  status: 'pending' | 'succeeded' | 'failed' | 'dead';
  attemptCount: number;
  nextAttemptAt: string | null;
  attempts: DeliveryAttempt[];
}

export interface DeliveryAttempt {
  id: string;
  statusCode: number | null;
  durationMs: number;
  responseBody: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface DeadDelivery {
  id: string;
  eventId: string;
  destinationId: string;
  attemptCount: number;
  updatedAt: string;
  destination: {
    id: string;
    name: string;
    url: string;
  };
}

export interface EventDetail {
  id: string;
  sourceId: string;
  externalId: string;
  type: string;
  payload: Record<string, unknown>;
  headers: Record<string, string | string[]>;
  receivedAt: string;
  deliveries: Delivery[];
}

export interface Source {
  id: string;
  slug: string;
  name: string;
  signingSecret?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Destination {
  id: string;
  sourceId: string;
  name: string;
  url: string;
  filterTypes: string[];
  active: boolean;
  signingSecret?: string;
  createdAt: string;
  updatedAt: string;
}
