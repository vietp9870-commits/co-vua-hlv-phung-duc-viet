import { ChessPlatform, PlatformRatings, VerifiedPlatformInfo } from '../types';

/**
 * Extract clean username even if parent pasted a full profile URL like:
 * - https://lichess.org/@/Fungdvie
 * - https://www.chess.com/member/hikaru
 */
export function extractCleanUsername(rawInput: string): string {
  let s = rawInput.trim();
  if (!s) return '';

  try {
    if (s.includes('lichess.org')) {
      const m = s.match(/lichess\.org\/@\/([a-zA-Z0-9_-]+)/i) || s.match(/lichess\.org\/user\/([a-zA-Z0-9_-]+)/i);
      if (m?.[1]) return m[1];
    }
    if (s.includes('chess.com')) {
      const m = s.match(/chess\.com\/(?:member|players)\/([a-zA-Z0-9_-]+)/i);
      if (m?.[1]) return m[1];
    }
  } catch {
    // Ignore URL parse errors
  }

  if (s.startsWith('@')) s = s.slice(1);
  return s.trim();
}

/**
 * Pure TypeScript deterministic password hash (works on both localhost and LAN HTTP on iPad
 * where WebCrypto crypto.subtle is unavailable over plain HTTP).
 */
export function hashPassword(password: string, salt = 'chesskid_fungdvie_2026'): string {
  const input = `${salt}::${password}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

async function fetchJsonWithFallback(urls: string[]): Promise<{ status: number; data: unknown }> {
  let lastStatus = 0;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      lastStatus = res.status;
      if (res.status === 404) {
        return { status: 404, data: null };
      }
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        return { status: res.status, data };
      }
    } catch {
      // Try next fallback URL
    }
  }
  return { status: lastStatus || 0, data: null };
}

/**
 * Verify in real time that a username genuinely exists on Lichess.org or Chess.com
 * and fetch their canonical handle, profile URL, avatar, and ratings.
 */
export async function verifyChessPlatformAccount(
  platform: ChessPlatform,
  rawUsername: string
): Promise<{ ok: true; info: VerifiedPlatformInfo } | { ok: false; error: string }> {
  const clean = extractCleanUsername(rawUsername);

  if (!clean) {
    return {
      ok: false,
      error: `Vui lòng nhập tên tài khoản (Username) trên ${
        platform === 'lichess' ? 'Lichess.org' : 'Chess.com'
      }!`,
    };
  }

  if (!/^[a-zA-Z0-9_-]{2,30}$/.test(clean)) {
    return {
      ok: false,
      error: 'Username chỉ bao gồm chữ cái không dấu, chữ số, gạch ngang (-) hoặc gạch dưới (_).',
    };
  }

  if (platform === 'lichess') {
    const encoded = encodeURIComponent(clean);
    const { status, data } = await fetchJsonWithFallback([
      `/api/lichess/user/${encoded}`,
      `https://lichess.org/api/user/${encoded}`,
    ]);

    if (status === 404) {
      return {
        ok: false,
        error: `Không tìm thấy tài khoản "${clean}" trên Lichess.org! Bạn hãy kiểm tra lại chính tả hoặc tạo tài khoản trên lichess.org trước nhé.`,
      };
    }

    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        error: 'Không kết nối được tới máy chủ Lichess.org. Vui lòng kiểm tra mạng Internet và thử lại!',
      };
    }

    const userObj = data as {
      id?: string;
      username?: string;
      url?: string;
      title?: string;
      disabled?: boolean;
      perfs?: {
        rapid?: { rating?: number };
        blitz?: { rating?: number };
        puzzle?: { rating?: number };
      };
    };

    if (userObj.disabled) {
      return {
        ok: false,
        error: `Tài khoản Lichess "${clean}" hiện đã bị đóng trên hệ thống Lichess.org.`,
      };
    }

    const canonical = userObj.username || clean;
    const ratings: PlatformRatings = {
      rapid: userObj.perfs?.rapid?.rating,
      blitz: userObj.perfs?.blitz?.rating,
      puzzle: userObj.perfs?.puzzle?.rating,
    };

    return {
      ok: true,
      info: {
        platform: 'lichess',
        username: canonical,
        normalizedId: `lichess:${canonical.toLowerCase()}`,
        profileUrl: userObj.url || `https://lichess.org/@/${canonical}`,
        title: userObj.title,
        ratings,
        verifiedAt: new Date().toISOString(),
      },
    };
  }

  // CHESS.COM VERIFICATION
  const lowerSlug = clean.toLowerCase();
  const encoded = encodeURIComponent(lowerSlug);
  const { status, data } = await fetchJsonWithFallback([
    `/api/chesscom/player/${encoded}`,
    `https://api.chess.com/pub/player/${encoded}`,
  ]);

  if (status === 404) {
    return {
      ok: false,
      error: `Không tìm thấy tài khoản "${clean}" trên Chess.com! Bạn hãy kiểm tra lại chính tả hoặc đăng ký trên chess.com trước nhé.`,
    };
  }

  if (!data || typeof data !== 'object') {
    return {
      ok: false,
      error: 'Không kết nối được tới máy chủ Chess.com. Vui lòng kiểm tra mạng Internet và thử lại!',
    };
  }

  const playerObj = data as {
    username?: string;
    url?: string;
    avatar?: string;
    title?: string;
    status?: string;
  };

  if (playerObj.status === 'closed' || playerObj.status === 'closed:fair_play_violations') {
    return {
      ok: false,
      error: `Tài khoản Chess.com "${clean}" hiện đã bị đóng trên Chess.com.`,
    };
  }

  // Extract pretty display casing from Chess.com profile URL if present
  const urlDisplayUser = playerObj.url ? playerObj.url.split('/').pop() : undefined;
  const canonical = urlDisplayUser || playerObj.username || clean;

  // Fetch ratings from /stats (best-effort)
  const ratings: PlatformRatings = {};
  const statsRes = await fetchJsonWithFallback([
    `/api/chesscom/player/${encoded}/stats`,
    `https://api.chess.com/pub/player/${encoded}/stats`,
  ]);
  if (statsRes.data && typeof statsRes.data === 'object') {
    const st = statsRes.data as {
      chess_rapid?: { last?: { rating?: number } };
      chess_blitz?: { last?: { rating?: number } };
      tactics?: { highest?: { rating?: number } };
    };
    ratings.rapid = st.chess_rapid?.last?.rating;
    ratings.blitz = st.chess_blitz?.last?.rating;
    ratings.puzzle = st.tactics?.highest?.rating;
  }

  return {
    ok: true,
    info: {
      platform: 'chesscom',
      username: canonical,
      normalizedId: `chesscom:${canonical.toLowerCase()}`,
      profileUrl: playerObj.url || `https://www.chess.com/member/${canonical}`,
      avatarUrl: playerObj.avatar,
      title: playerObj.title,
      ratings,
      verifiedAt: new Date().toISOString(),
    },
  };
}
