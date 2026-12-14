// FR-4.5: the body (male/female) every 3D model and demo figure shows. Loaded
// once from the profile at the top of the signed-in app and shared, so each
// screen showing the model doesn't fetch the profile again. Edit Profile
// calls `refresh` after a save so a new choice shows straight away.

import { getProfile, type GymSupabaseClient } from 'api-client';
import { resolveBodyModel, type BodyModel } from 'core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface BodyVariantValue {
  variant: BodyModel;
  refresh: () => void;
}

// Outside a provider (screens rendered alone, e.g. in tests): the male body, as before FR-4.5.
const BodyVariantContext = createContext<BodyVariantValue>({ variant: 'male', refresh: () => {} });

export function BodyVariantProvider({
  client,
  userId,
  children,
}: {
  client: GymSupabaseClient;
  userId: string;
  children: ReactNode;
}) {
  const [variant, setVariant] = useState<BodyModel>('male');
  const [loadCount, setLoadCount] = useState(0);
  const refresh = useCallback(() => setLoadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    getProfile(client, userId).then(({ data }) => {
      if (!cancelled && data) setVariant(resolveBodyModel(data.biological_sex, data.body_model));
    });
    return () => {
      cancelled = true;
    };
  }, [client, userId, loadCount]);

  const value = useMemo(() => ({ variant, refresh }), [variant, refresh]);
  return <BodyVariantContext.Provider value={value}>{children}</BodyVariantContext.Provider>;
}

/** The body to pass as `variant` to BodyModel and DemoFigure. */
export function useBodyVariant(): BodyModel {
  return useContext(BodyVariantContext).variant;
}

/** Reloads the body from the profile (after the user changes it). */
export function useRefreshBodyVariant(): () => void {
  return useContext(BodyVariantContext).refresh;
}
