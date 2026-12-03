'use strict';

const cms = require('./_lib/cms');

// POST /api/logout
module.exports = cms.route({
  async POST(req, res) {
    cms.endSession(req, res);
    return { ok: true };
  },
});
