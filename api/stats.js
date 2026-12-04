import { route } from '../lib/server/http.js';
import { stats } from '../lib/server/service.js';

export default route({ GET: () => stats() });
