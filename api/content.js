'use strict';

const cms = require('./_lib/cms');

// GET  /api/content  → { data, sha }
// POST /api/content  { data, sha, images: [{ name, base64 }] } → { sha, commit }
module.exports = cms.route({
  async GET(req) {
    cms.requireAuth(req);
    return cms.loadContent();
  },

  async POST(req) {
    cms.requireAuth(req);
    const { data, sha, images } = await cms.readJson(req);
    return cms.saveContent({ data, sha, images });
  },
});
