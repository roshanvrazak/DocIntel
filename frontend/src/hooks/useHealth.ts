import { useEffect, useState } from 'react';
import { healthApi } from '../services/api';
import type { HealthResponse } from '../types';

export function useHealth(): HealthResponse | null {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const response = await healthApi.check();
        if (active) setHealth(response);
      } catch {
        if (active) setHealth(null);
      }
    };
    void check();
    const timer = window.setInterval(check, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  return health;
}
