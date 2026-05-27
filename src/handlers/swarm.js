const { handleError, AppError, ERROR_CODES } = require('../lib/errors');

/**
 * GET /api/v1/swarm?hash=<hash>
 * Returns live peer stats from TorrServer for a given torrent hash.
 * If hash is omitted, returns stats for all torrents currently in TorrServer.
 */
function handleSwarmRequest(httpRes, hash, torrserver, logger, requestId) {
  torrserver.makeTorrServerRequest(
    'POST',
    '/torrents',
    { action: 'list' },
    (statusCode, data) => {
      if (statusCode !== 200) {
        handleError(
          httpRes,
          new AppError(ERROR_CODES.TORRSERVER_CONNECTION_FAILED, 'TorrServer list failed', 502),
          logger,
          'v1',
          requestId,
        );
        return;
      }

      let list;
      try {
        list = JSON.parse(data);
      } catch (e) {
        handleError(
          httpRes,
          new AppError(ERROR_CODES.JSON_PARSE_ERROR, 'Failed to parse TorrServer response', 500),
          logger,
          'v1',
          requestId,
        );
        return;
      }

      if (!Array.isArray(list)) list = [];

      function mapTorrent(t) {
        const stat   = t.stat        || t.Stat        || {};
        const peers  = stat.PeersNum != null ? stat.PeersNum  : (t.peers_num  != null ? t.peers_num  : null);
        const seeds  = stat.SeedNum  != null ? stat.SeedNum   : (t.seed_num   != null ? t.seed_num   : null);
        const active = stat.ActivePeers != null ? stat.ActivePeers : null;
        return {
          hash:             (t.hash  || t.Hash  || '').toLowerCase(),
          title:             t.title || t.Title || '',
          connected_peers:   active  != null ? active : peers,
          total_peers:       peers,
          seeds:             seeds,
          torrent_status:    t.stat_string || t.StatString || null,
          note: 'connected — active peers in TorrServer right now; total_peers — full swarm from announce',
        };
      }

      if (hash) {
        const found = list.find(function (t) {
          return (t.hash || t.Hash || '').toLowerCase() === hash.toLowerCase();
        });
        if (!found) {
          // Торрент не добавлен в TorrServer — вернуть нули, не ошибку
          const body = JSON.stringify({
            hash: hash,
            connected_peers: null,
            total_peers: null,
            seeds: null,
            torrent_status: 'not_in_torrserver',
            note: 'Torrent is not loaded in TorrServer yet',
          });
          httpRes.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
          httpRes.end(body);
          return;
        }
        const body = JSON.stringify(mapTorrent(found));
        httpRes.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
        httpRes.end(body);
      } else {
        const body = JSON.stringify(list.map(mapTorrent));
        httpRes.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
        httpRes.end(body);
      }
    },
  );
}

module.exports = { handleSwarmRequest };
