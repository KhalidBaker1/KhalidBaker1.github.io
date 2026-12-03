'use strict';

const cms = require('./_lib/cms');

// POST /api/login  { password, remember }
module.exports = cms.route({
  async POST(req, res) {
    const problem = cms.configError();
    if (problem) throw cms.httpError(503, problem);

    const { password, remember } = await cms.readJson(req);
    if (!cms.passwordMatches(password)) {
      await cms.sleep(800); // maakt wachtwoorden raden traag
      if (cms.looksLikeGithubToken(password)) {
        throw cms.httpError(
          401,
          'Dit is je GitHub-token, niet je wachtwoord. Log in met het wachtwoord dat bij CMS_PASSWORD in Vercel staat.',
        );
      }
      throw cms.httpError(401, 'Dat wachtwoord klopt niet.');
    }

    cms.startSession(req, res, Boolean(remember));
    return { ok: true };
  },
});
