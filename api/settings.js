import { route, bodyOf } from '../lib/server/http.js';
import { getSettings, saveSettings } from '../lib/server/service.js';

export default route({
  GET: () => getSettings(),
  PUT: (req) => saveSettings(bodyOf(req)),
});
