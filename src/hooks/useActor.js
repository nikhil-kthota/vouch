import { useEffect, useState } from 'react';
import { getActor } from '../lib/actor.js';

export function useActor() {
  const [name, setName] = useState(getActor());
  useEffect(() => {
    const on = () => setName(getActor());
    window.addEventListener('vouch:actor', on);
    return () => window.removeEventListener('vouch:actor', on);
  }, []);
  return name;
}
