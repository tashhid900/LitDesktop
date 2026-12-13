import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { DEFAULT_SORTING_RULES } from './src/data/initialDesktop.ts';
import {
  buildZipArchiveBytes,
  getInstallerBundleContents,
} from './src/utils/win11InstallerBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadDesktopUiBundleHtml(): string | undefined {
  try {
    const bundlePath = path.join(__dirname, 'desktop-bundle', 'LitDesktop_UI.html');
    if (fs.existsSync(bundlePath)) {
      return fs.readFileSync(bundlePath, 'utf8');
    }
  } catch {
    // Fallback cleanly without embedded UI bundle if missing
  }
  return undefined;
}

const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface ChatRequestBody {
  model?: string;
  systemInstruction?: string;
  history?: ChatHistoryTurn[];
  message?: string;
}

function getThinkingLevelForModel(model: string): ThinkingLevel {
  if (model === 'gemini-3.1-flash-lite') return ThinkingLevel.MINIMAL;
  if (model === 'gemini-4-hydrogen') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.HIGH;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/installer/ui-bundle.html', (_req, res) => {
    const uiHtml = loadDesktopUiBundleHtml();
    if (!uiHtml) {
      return res.status(404).send('Desktop UI bundle not yet built.');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(uiHtml);
  });

  app.get('/api/installer/LitDesktop_Win11_Installer.zip', (_req, res) => {
    const uiHtml = loadDesktopUiBundleHtml();
    const bundle = getInstallerBundleContents(
      DEFAULT_SORTING_RULES,
      {
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        enableScheduledSweep: false,
        sweepIntervalMinutes: 60,
        launchAfterInstall: true,
      },
      uiHtml
    );
    const zipBytes = buildZipArchiveBytes(
      bundle.map((f) => ({
        name: f.name,
        content: f.content,
        binaryBytes: f.binaryBytes,
      }))
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="LitDesktop_Win11_Installer.zip"'
    );
    res.send(Buffer.from(zipBytes));
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = (req.body || {}) as ChatRequestBody;
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        return res.status(400).json({ error: 'Message text is required.' });
      }

      const model =
        typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
          ? body.model
          : 'gemini-4-hydrogen';

      const systemInstruction =
        typeof body.systemInstruction === 'string' && body.systemInstruction.trim().length > 0
          ? body.systemInstruction.trim()
          : 'You are LitDesktop AI, a concise Windows 11 desktop organization and storage assistant.';

      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history = rawHistory
        .filter(
          (item) =>
            item &&
            (item.role === 'user' || item.role === 'model') &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
        )
        .map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        }));

      const ai = getGeminiClient();
      const chat = ai.chats.create({
        model,
        history,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: getThinkingLevelForModel(model),
          },
        },
      });

      const response = await chat.sendMessage({ message });
      return res.json({
        reply: response.text ?? '',
        model,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg === 'MISSING_API_KEY') {
        return res.status(401).json({
          error:
            'No Gemini API key is configured on the server yet. Add your GEMINI_API_KEY (from any account) in Settings > Secrets and try again.',
        });
      }
      if (
        errMsg.includes('PERMISSION_DENIED') ||
        errMsg.includes('API_KEY_INVALID') ||
        errMsg.includes('403') ||
        errMsg.includes('400')
      ) {
        return res.status(403).json({
          error:
            'Gemini API key was rejected or lacks permission for this model. Verify your GEMINI_API_KEY in Settings > Secrets.',
          details: errMsg,
        });
      }
      if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
        return res.status(429).json({
          error:
            'Quota or paid-tier limit reached for the selected model. Check your key billing/quota in Settings > Secrets or switch to gemini-4-hydrogen / gemini-3.1-flash-lite.',
          details: errMsg,
        });
      }
      return res.status(500).json({
        error: 'Failed to generate assistant response.',
        details: errMsg,
      });
    }
  });

  const distDir = path.join(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isProdStart =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndexPath));

  if (isProdStart) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      if (fs.existsSync(distIndexPath)) {
        app.use(express.static(distDir));
        app.get('*', (_req, res) => {
          res.sendFile(distIndexPath);
        });
      } else {
        throw viteErr;
      }
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`LitDesktop server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LitDesktop server:', err);
  process.exit(1);
});
