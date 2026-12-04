import { route } from '../lib/server/http.js';
import { listVendors } from '../lib/server/service.js';

export default route({ GET: () => listVendors() });
