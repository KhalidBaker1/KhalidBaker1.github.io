'use strict';

const cms = require('./_lib/cms');

// GET /api/session  → is het CMS ingesteld en ben je ingelogd?
module.exports = cms.route({
  async GET(req) {
    const problem = cms.configError();
    return { configured: !problem, problem, authenticated: cms.isAuthenticated(req) };
  },
});
