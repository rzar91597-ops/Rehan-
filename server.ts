import express from 'express';
import http from 'http';
import fs from 'fs';
import dotenv from 'dotenv';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import nodeCrypto from 'node:crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import mqtt from 'mqtt';
import cookieParser from 'cookie-parser';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Part,
} from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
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

let liveAiSingleton: GoogleGenAI | null = null;
function getLiveAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  if (!liveAiSingleton) {
    liveAiSingleton = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return liveAiSingleton;
}

let speechAiSingleton: GoogleGenAI | null = null;
function getSpeechAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  if (!speechAiSingleton) {
    speechAiSingleton = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return speechAiSingleton;
}

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'save_memory',
    description:
      'Save a lasting personal fact, preference, habit, or goal about the user so you remember it in future conversations.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: {
          type: Type.STRING,
          description: 'Concise statement of the fact or preference about the user.',
        },
        category: {
          type: Type.STRING,
          description: 'Category: preference, personal, work, or goal.',
        },
      },
      required: ['fact', 'category'],
    },
  },
  {
    name: 'create_task',
    description:
      'Add a new actionable to-do item or reminder to the user task list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear, concise task title.',
        },
        priority: {
          type: Type.STRING,
          description: 'Priority level: low, medium, or high.',
        },
        dueLabel: {
          type: Type.STRING,
          description: 'Optional due date or time label (e.g., "Today 6 PM", "Tomorrow").',
        },
      },
      required: ['title', 'priority'],
    },
  },
  {
    name: 'complete_task',
    description:
      'Mark an existing task as completed when the user says they finished it.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskTitle: {
          type: Type.STRING,
          description: 'Exact or partial title of the task to mark complete.',
        },
      },
      required: ['taskTitle'],
    },
  },
  {
    name: 'save_note',
    description:
      'Save a structured note, summary, draft, list, or reference snippet to the user Notes vault.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short descriptive title for the note.',
        },
        content: {
          type: Type.STRING,
          description: 'Full body text of the note in clean markdown or plain text.',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'place_call',
    description:
      'Place a phone call directly from the user Call Log (including "last call", "last missed call", "last incoming", "last outgoing", or caller name), a saved contact, or a phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description:
            'Caller name from Call Log, Contact name, "last call", "last missed call", or phone number to dial.',
        },
        preferCallLog: {
          type: Type.BOOLEAN,
          description:
            'Set true when the user wants to dial directly from their Call Log or recent calls.',
        },
        callTypeFilter: {
          type: Type.STRING,
          description:
            'Optional call log filter: any, missed, incoming, or outgoing.',
        },
      },
      required: ['target'],
    },
  },
  {
    name: 'schedule_calendar_event',
    description:
      'Prepare a new Google Calendar event for the user to confirm and save.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: {
          type: Type.STRING,
          description: 'Title of the meeting or calendar event.',
        },
        startIso: {
          type: Type.STRING,
          description: 'ISO 8601 start date-time string (e.g. 2026-12-03T10:00:00).',
        },
        endIso: {
          type: Type.STRING,
          description: 'ISO 8601 end date-time string (default 1 hour after start).',
        },
        location: {
          type: Type.STRING,
          description: 'Optional meeting location or link.',
        },
        description: {
          type: Type.STRING,
          description: 'Optional agenda or notes for the event.',
        },
      },
      required: ['summary', 'startIso', 'endIso'],
    },
  },
  {
    name: 'send_email',
    description:
      'Draft a Gmail message for the user to review and confirm before sending.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: {
          type: Type.STRING,
          description: 'Recipient email address.',
        },
        subject: {
          type: Type.STRING,
          description: 'Email subject line.',
        },
        body: {
          type: Type.STRING,
          description: 'Email message body in plain text.',
        },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'create_google_task',
    description:
      'Prepare a new task to add to the user Google Tasks list after confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short task title.',
        },
        notes: {
          type: Type.STRING,
          description: 'Optional task notes.',
        },
        dueIso: {
          type: Type.STRING,
          description: 'Optional ISO 8601 due date.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'delete_memory',
    description:
      'Forget or delete a specific saved fact from long-term memory, or clear all memories when the user explicitly asks to wipe all memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Keyword or phrase matching the memory fact to forget (e.g., "workout", "coffee").',
        },
        clearAll: {
          type: Type.BOOLEAN,
          description: 'Set true only if user explicitly asks to delete ALL saved memories.',
        },
      },
    },
  },
  {
    name: 'update_persona',
    description:
      'Directly update any user profile, assistant persona, voice, language, tone, auto-speak, custom instructions, or Owner Voice Lock setting without the user visiting the Memory tab.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        userName: { type: Type.STRING, description: 'User full or first name.' },
        addressAs: {
          type: Type.STRING,
          description: 'How Jarvis should address the user (e.g., Sir, Boss, Rehan).',
        },
        assistantName: {
          type: Type.STRING,
          description: 'Custom name for the assistant (e.g., Jarvis, Friday).',
        },
        bio: {
          type: Type.STRING,
          description: 'Short summary about the user role, routine, or interests.',
        },
        languageMode: {
          type: Type.STRING,
          description: 'One of: auto, hinglish, english, hindi.',
        },
        toneMode: {
          type: Type.STRING,
          description: 'One of: jarvis, versatile, warm, concise, analytical.',
        },
        voiceName: {
          type: Type.STRING,
          description: 'One of: Kore, Puck, Charon, Fenrir, Zephyr.',
        },
        autoSpeak: {
          type: Type.BOOLEAN,
          description: 'Automatically read assistant text replies aloud.',
        },
        alwaysActive: {
          type: Type.BOOLEAN,
          description:
            'Keep Jarvis voice link continuously active across all tabs with auto-reconnect and keep-alive.',
        },
        lockScreenMode: {
          type: Type.BOOLEAN,
          description:
            'Keep voice audio & lock-screen MediaSession controls running even when phone screen is locked.',
        },
        customInstructions: {
          type: Type.STRING,
          description: 'Persistent custom behavior instructions for the assistant.',
        },
        voiceLockEnabled: {
          type: Type.BOOLEAN,
          description:
            'Enable or disable Owner Voice Lock so Jarvis speaks and obeys ONLY when the enrolled owner speaks ("sirf meri awaaz suno", "koi aur bole to na bole").',
        },
      },
    },
  },
  {
    name: 'delete_task',
    description: 'Delete a task from the user task list by matching title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskTitle: {
          type: Type.STRING,
          description: 'Exact or partial title of the task to remove.',
        },
      },
      required: ['taskTitle'],
    },
  },
  {
    name: 'delete_note',
    description: 'Delete a saved note from the user Notes vault by matching title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteTitle: {
          type: Type.STRING,
          description: 'Exact or partial title of the note to delete.',
        },
      },
      required: ['noteTitle'],
    },
  },
  {
    name: 'set_app_control',
    description:
      'Switch app appearance theme (dark/light) or navigate to a specific workspace view when requested.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        theme: {
          type: Type.STRING,
          description: 'Optional theme: dark or light.',
        },
        openView: {
          type: Type.STRING,
          description:
            'Optional view tab to open: chat, voice, vision, home, apps, calls, google, workspace, memory, or permissions.',
        },
        lockScreenHud: {
          type: Type.BOOLEAN,
          description:
            'Set true to open the OLED Lock-Screen HUD display, or false to exit back to normal view.',
        },
      },
    },
  },
  {
    name: 'send_whatsapp',
    description:
      'Send or prepare a pre-filled WhatsApp message to a saved contact, recent Call Log entry ("last call", "last missed call"), phone number, or open WhatsApp picker.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description:
            'Contact name (e.g. "Mom", "Rahul"), Call Log entry ("last call", "last missed call"), phone number, or "picker" if no recipient was named.',
        },
        message: {
          type: Type.STRING,
          description: 'Message text to pre-fill/send in WhatsApp.',
        },
      },
      required: ['message'],
    },
  },
  {
    name: 'send_sms',
    description:
      'Send a native SMS text message (direct SMS on Android APK or SMS composer) to a saved contact, Call Log entry, or phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description: 'Contact name, Call Log entry ("last call", "last missed call"), or phone number.',
        },
        message: {
          type: Type.STRING,
          description: 'SMS body text.',
        },
      },
      required: ['target', 'message'],
    },
  },
  {
    name: 'send_dual_message',
    description:
      'Send the same message via BOTH WhatsApp AND SMS together to a saved contact, recent Call Log entry ("last call", "last missed call"), or phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description: 'Contact name, Call Log entry ("last call", "last missed call"), or phone number.',
        },
        message: {
          type: Type.STRING,
          description: 'Message text to send on both WhatsApp and SMS.',
        },
      },
      required: ['target', 'message'],
    },
  },
  {
    name: 'navigate_maps',
    description:
      'Open Google Maps for turn-by-turn directions or place search.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destination: {
          type: Type.STRING,
          description: 'Destination address, landmark, city, or place search query.',
        },
        origin: {
          type: Type.STRING,
          description: 'Optional starting location.',
        },
        mode: {
          type: Type.STRING,
          description: 'Optional travel mode: driving, walking, or transit.',
        },
      },
      required: ['destination'],
    },
  },
  {
    name: 'play_media',
    description:
      'Search and play real songs, music tracks, artists, moods, or playlists directly inside Jarvis built-in Music Player (default), or open in YouTube, Spotify, or YouTube Music when specifically requested.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        platform: {
          type: Type.STRING,
          description:
            'Media player target: "jarvis" (default — plays immediately inside Jarvis built-in Music Player), or "youtube", "spotify", or "ytmusic" only if the user explicitly asks for that external app.',
        },
        query: {
          type: Type.STRING,
          description:
            'Song name, artist, mood, or playlist to play (e.g., "Kesariya Arijit Singh", "Bollywood romantic songs", "Believer Imagine Dragons").',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'control_music',
    description:
      'Control music playback inside Jarvis Music Player: pause, resume, next track, previous track, stop music, toggle shuffle, toggle repeat, open video mode, or switch to the Music player view.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: pause, resume, next, previous, stop, shuffle, repeat, video_mode, open_music_view.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'open_app',
    description:
      'Open any connected device or web app (e.g. Instagram, Telegram, Gmail, Google Drive, Google Photos, Google Meet, Amazon, Flipkart, Zomato, Uber, X, LinkedIn, or any custom app added by the user), optionally with a search query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: {
          type: Type.STRING,
          description: 'Name of the app to open (e.g. "Instagram", "Google Drive", "Amazon", "Telegram").',
        },
        query: {
          type: Type.STRING,
          description: 'Optional search query inside that app.',
        },
        url: {
          type: Type.STRING,
          description: 'Optional explicit https URL if opening a specific web page.',
        },
      },
      required: ['appName'],
    },
  },
  {
    name: 'close_app',
    description:
      'Close or dismiss an open connected app overlay, call screen, lock HUD, internal panel (Vision, Home, Apps, Calls, Google, Tasks, Memory, Security), or disconnect/pause a connected app by name (or "all").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appName: {
          type: Type.STRING,
          description:
            'Name of the app or panel to close (e.g. "Instagram", "YouTube", "WhatsApp", "Vision", "Home", "all").',
        },
        disconnect: {
          type: Type.BOOLEAN,
          description:
            'Optional: set true to pause/disconnect that connected app integration inside Jarvis Connected Apps.',
        },
      },
      required: ['appName'],
    },
  },
  {
    name: 'share_content',
    description:
      'Hand off text, notes, or drafts to the phone native Share Sheet so the user can send it to any installed app on their device.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Short title for the shared item.',
        },
        text: {
          type: Type.STRING,
          description: 'Text content to share to phone apps.',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'control_smart_device',
    description:
      'Control smart home devices and IoT appliances (lights, AC/thermostat, fan, smart plug, door lock, TV, curtains, speaker) by name, room, or "all" group command.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target: {
          type: Type.STRING,
          description:
            'Device name or category (e.g. "Living Room Light", "Bedroom AC", "Fan", "Main Door Lock", "all lights", "all").',
        },
        room: {
          type: Type.STRING,
          description: 'Optional room name filter (e.g. "Bedroom", "Living Room", "Kitchen").',
        },
        action: {
          type: Type.STRING,
          description:
            'One of: turn_on, turn_off, toggle, set_brightness, set_temperature, set_fan_speed, set_color, lock, unlock.',
        },
        value: {
          type: Type.NUMBER,
          description:
            'Optional numeric value: brightness/fan speed (0-100) or AC temperature in Celsius (16-32).',
        },
        colorHex: {
          type: Type.STRING,
          description: 'Optional 6-digit hex color for RGB smart lights (e.g. "#38BDF8").',
        },
      },
      required: ['target', 'action'],
    },
  },
  {
    name: 'run_smart_routine',
    description:
      'Execute an Alexa-style multi-device smart home routine or scene (e.g. "Good Morning", "Movie Night", "Good Night", "Leaving Home").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        routineName: {
          type: Type.STRING,
          description: 'Name or trigger phrase of the routine to run.',
        },
      },
      required: ['routineName'],
    },
  },
  {
    name: 'manage_smart_routine',
    description:
      'Create, toggle, schedule, or delete a smart home automation routine directly when requested by the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'One of: create, toggle, delete.',
        },
        name: {
          type: Type.STRING,
          description: 'Routine name (e.g. "Sleep Mode", "Study Time").',
        },
        triggerPhrase: {
          type: Type.STRING,
          description: 'Voice trigger phrase for the routine.',
        },
        scheduleTime: {
          type: Type.STRING,
          description: 'Optional daily 24-hour HH:MM schedule time (e.g. "22:30").',
        },
        scheduleEnabled: {
          type: Type.BOOLEAN,
          description: 'Enable or pause daily scheduled trigger.',
        },
        enabled: {
          type: Type.BOOLEAN,
          description: 'Enable or pause the routine.',
        },
        speakAnnouncement: {
          type: Type.STRING,
          description: 'Optional spoken confirmation message when the routine triggers.',
        },
        actions: {
          type: Type.ARRAY,
          description: 'List of device actions for this routine when creating.',
          items: {
            type: Type.OBJECT,
            properties: {
              deviceName: { type: Type.STRING },
              action: { type: Type.STRING },
              value: { type: Type.NUMBER },
            },
            required: ['deviceName', 'action'],
          },
        },
      },
      required: ['mode', 'name'],
    },
  },
  {
    name: 'analyze_vision',
    description:
      'Capture and analyze a frame from the device live camera using computer vision & neural object recognition, OCR text extraction, or security inspection.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'Analysis mode: detect (objects + bounding boxes), ocr (text/documents), describe (full scene), or security (anomalies/safety).',
        },
        prompt: {
          type: Type.STRING,
          description: 'Optional focused visual question or target object to look for.',
        },
      },
    },
  },
  {
    name: 'control_internal_app',
    description:
      'Execute internal application controls: switch active view, toggle theme, enable/disable a connected app by name, toggle always-active or lock-screen modes, toggle auto-speak, export workspace snapshot, or lock down sensitive permissions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: switch_view, set_theme, toggle_connected_app, set_always_active, set_lock_screen_mode, set_auto_speak, open_lock_hud, export_workspace, lockdown_permissions.',
        },
        target: {
          type: Type.STRING,
          description:
            'Target view name ("chat", "voice", "music", "videos", "vision", "location", "home", "apps", "calls", "google", "workspace", "memory", "permissions", "hub", "hisab", "docs", "life", "contractor", "tools"), theme ("dark" | "light"), or connected app name.',
        },
        enabled: {
          type: Type.BOOLEAN,
          description: 'Boolean toggle state when enabling/disabling an app or mode.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'set_permission_policy',
    description:
      'Update a system-level permission policy (allow, ask, or deny) or toggle Voice Lock requirement for hardware, data, or internal app controls.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        permissionId: {
          type: Type.STRING,
          description:
            'One of: camera, microphone, screen_control, notifications, geolocation, bluetooth, contacts_data, google_workspace, smart_home_iot, internal_app_control.',
        },
        accessLevel: {
          type: Type.STRING,
          description: 'Policy level: allow, ask, or deny.',
        },
        requireVoiceLock: {
          type: Type.BOOLEAN,
          description: 'Optional boolean to enforce Owner Voice Lock before executing high-privilege actions in this category.',
        },
      },
      required: ['permissionId', 'accessLevel'],
    },
  },
  {
    name: 'generate_svg_image',
    description:
      'Generate and directly display an original vector SVG and high-resolution PNG graphic, illustration, icon, logo, diagram, chart, or poster inline in chat.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description:
            'Detailed visual description of what to draw (subject, colors, composition, mood, lighting, shapes, labels).',
        },
        title: {
          type: Type.STRING,
          description: 'Short 2 to 6 word title for the generated graphic.',
        },
        aspectRatio: {
          type: Type.STRING,
          description: 'Aspect ratio: "1:1", "16:9", "4:3", or "3:4". Defaults to "1:1".',
        },
        style: {
          type: Type.STRING,
          description:
            'Visual style: "illustration", "hud", "minimal", "diagram", "poster", or "icon".',
        },
      },
      required: ['prompt', 'title'],
    },
  },
  {
    name: 'search_photos',
    description:
      'Search and directly display real, verified photographs of people, places, landmarks, animals, science, or objects inline in chat.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Concise, clean English search subject for the photo (e.g., "Taj Mahal", "Albert Einstein", "Bengal Tiger", "Eiffel Tower", "Saturn planet").',
        },
        limit: {
          type: Type.NUMBER,
          description: 'Number of photos to display (1 to 4, default 4).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'send_chat_photo',
    description:
      'Generate and send a crisp, realistic or architectural/interior design AI photo directly inline inside the chat reply (just like ChatGPT). Proactively call this whenever the user discusses or asks about visual subjects, interior work (gypsum ceiling, POP false ceiling, cove lighting, modular kitchen, wardrobe, TV unit, sofa, bathroom tiles, wall paint, 3D elevation), rooms, buildings, decor, products, OR asks to see/send a photo, picture, design, or sample.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description:
            'Crisp English photorealistic description of the exact design/scene to render (e.g., "Modern gypsum false ceiling in a contemporary living room with warm LED cove lighting and recessed spotlights, interior photography").',
        },
        title: {
          type: Type.STRING,
          description:
            'Short descriptive title shown below the inline photo (2 to 7 words, e.g., "Modern Gypsum False Ceiling Design").',
        },
        searchQuery: {
          type: Type.STRING,
          description:
            'Short 2-4 word English fallback query (e.g., "gypsum false ceiling") for real reference lookup if needed.',
        },
        aspectRatio: {
          type: Type.STRING,
          description: 'Aspect ratio: "4:3", "16:9", or "1:1". Defaults to "4:3".',
        },
        style: {
          type: Type.STRING,
          description:
            'Visual style such as "Realistic", "Modern Interior", "3D Render", or "Architectural".',
        },
      },
      required: ['prompt', 'title'],
    },
  },
  {
    name: 'control_screen',
    description:
      'Request live screen sharing, stop sharing, navigate workspace tabs, scroll, click visible UI buttons/links, type text into visible inputs, copy text to clipboard, or point out a target on an external shared screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: start_share, stop_share, navigate_tab, scroll, click_element, type_text, copy_clipboard, guide_external_target.',
        },
        target: {
          type: Type.STRING,
          description:
            'Visible button/input label, tab name (chat, voice, vision, home, apps, calls, google, workspace, memory, permissions), or scroll direction (up, down, top, bottom).',
        },
        text: {
          type: Type.STRING,
          description: 'Text to type into an input field or copy to clipboard.',
        },
        submit: {
          type: Type.BOOLEAN,
          description: 'Optional boolean to submit/press Enter after typing text.',
        },
        xPct: {
          type: Type.NUMBER,
          description: 'Horizontal coordinate (0-100) for guide_external_target on a shared screen.',
        },
        yPct: {
          type: Type.NUMBER,
          description: 'Vertical coordinate (0-100) for guide_external_target on a shared screen.',
        },
        instruction: {
          type: Type.STRING,
          description: 'Clear 1-line guidance explaining what to click or do at the target coordinate.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'inspect_screen',
    description:
      'Capture and inspect the currently shared screen frame with neural vision/OCR, or prompt the user to start screen sharing if not active yet.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: 'Inspection mode: describe, ocr, detect, or security.',
        },
        focus: {
          type: Type.STRING,
          description: 'What specific detail, error message, or UI element to inspect on the shared screen.',
        },
      },
    },
  },
  {
    name: 'control_external_app',
    description:
      'Operate external desktop or mobile apps (launch app, close app, click/tap at screen coordinates, type text, press keyboard/media keys, scroll, or open URLs) through the paired External Device Bridge.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: open_app, close_app, click_xy, type_text, press_key, scroll, open_url.',
        },
        appName: {
          type: Type.STRING,
          description:
            'External app name (e.g., "WhatsApp", "Chrome", "Spotify", "Instagram", "YouTube", "Notepad", "Calculator", "VS Code").',
        },
        xPct: {
          type: Type.NUMBER,
          description:
            'Horizontal screen percentage (0-100) for click_xy based on the shared screen.',
        },
        yPct: {
          type: Type.NUMBER,
          description:
            'Vertical screen percentage (0-100) for click_xy based on the shared screen.',
        },
        text: {
          type: Type.STRING,
          description: 'Text to type via type_text, or https URL for open_url.',
        },
        key: {
          type: Type.STRING,
          description:
            'Key or shortcut for press_key: ENTER, TAB, ESC, BACK, HOME, BACKSPACE, SPACE, ALT_TAB, CTRL_C, CTRL_V, MEDIA_PLAY_PAUSE, VOLUME_UP, VOLUME_DOWN, UP, DOWN.',
        },
        direction: {
          type: Type.STRING,
          description: 'Scroll direction for scroll: up or down.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'diagnose_and_repair_jarvis',
    description:
      'Run Jarvis Self-Heal diagnostics and automatically repair internal malfunctions (corrupt local storage slices, stuck chat/image streams, orphaned Voice Lock config, crashed Live Voice/audio session, missing permissions, or External Bridge issues). Use whenever the user reports any error, freeze, voice glitch, broken state, or asks Jarvis to fix itself.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description:
            'One of: auto_repair (default — inspect everything and fix all detected issues), diagnose (scan only & open diagnostics), fix_voice, fix_storage, fix_apps, fix_permissions.',
        },
        symptom: {
          type: Type.STRING,
          description:
            'Short description of the problem reported by the user (e.g., "voice not responding", "chat stuck streaming", "error on screen").',
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'sing_song',
    description:
      'Compose original song lyrics, musical chords/tempo, and sing them aloud using Jarvis vocal audio synthesis. Use whenever the user asks Jarvis to sing a song, rap, lullaby, birthday song, romantic song, or perform vocals (e.g., "Gana gao", "Sing a song", "Koi Hindi song sunao", "Birthday song gao").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description:
            'Topic, theme, mood, or lyrics request for the song (e.g., "barish aur chai par romantic Hindi song", "motivational rap for coding", "happy birthday song for Rahul").',
        },
        language: {
          type: Type.STRING,
          description:
            'Preferred singing language: hindi, hinglish, english, or punjabi.',
        },
        genre: {
          type: Type.STRING,
          description:
            'Optional musical style: bollywood, lofi, acoustic, pop, sufi, rap, lullaby, ghazal.',
        },
        mood: {
          type: Type.STRING,
          description:
            'Optional emotional mood: joyful, romantic, calm, energetic, soulful, playful.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'delete_chat',
    description:
      'Delete the current conversation, conversations matching a title/topic, or clear all chat history. Use whenever the user says "Ye chat delete karo", "Delete this chat", "Purani chat hatao", "Saari chats delete karo", or "Clear chat history".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scope: {
          type: Type.STRING,
          description:
            'One of: current (delete active conversation), by_title (delete chats matching titleQuery), all (clear all conversations).',
        },
        titleQuery: {
          type: Type.STRING,
          description:
            'Optional chat title or topic keyword when scope is by_title.',
        },
      },
      required: ['scope'],
    },
  },
  {
    name: 'delete_media',
    description:
      'Delete photos, videos, attached files, generated SVG/PNG graphics, sung songs, or Vision camera/screen captures inside Jarvis. Use whenever the user asks to delete a photo, video, image, song, or capture (e.g., "Photo delete karo", "Video hatao", "Ye photo aur video delete karo", "Saari photos delete karo").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mediaType: {
          type: Type.STRING,
          description:
            'One of: photo (photo gallery results & photo attachments), video (video attachments), image (both photos and generated SVG/PNG graphics), generated_graphic (only SVG/PNG graphics), song (generated sung songs), vision_scan (saved camera/screen scans), all (all photos, videos, graphics, songs, and scans).',
        },
        scope: {
          type: Type.STRING,
          description:
            'One of: latest (most recent matching item in current chat/history), all (all matching items), matching (items matching query).',
        },
        query: {
          type: Type.STRING,
          description:
            'Optional title, filename, or keyword when scope is matching.',
        },
      },
      required: ['mediaType', 'scope'],
    },
  },
  {
    name: 'get_current_location',
    description:
      'Fetch the user real-time GPS location, exact street address, neighborhood/area, city, state, postal code, and optional nearby landmarks or essential places (hospitals, ATMs, petrol pumps, restaurants). Use whenever the user asks "Mai kahan hoon?", "Where am I?", "Meri current location batao", "Mera address kya hai?", or asks for places near them.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        refresh: {
          type: Type.BOOLEAN,
          description: 'Set true to request a fresh GPS reading from the device.',
        },
        nearbyCategory: {
          type: Type.STRING,
          description:
            'Optional category of nearby places to find around the user (e.g., "hospital", "atm", "fuel", "restaurant", "pharmacy", "police", "transit").',
        },
        openLocationTab: {
          type: Type.BOOLEAN,
          description:
            'Optional: set true if the user asked to open the interactive GPS Map / Location tab.',
        },
        shareLocation: {
          type: Type.BOOLEAN,
          description:
            'Optional: set true if the user asked to share their current location link via the phone Share Sheet.',
        },
      },
    },
  },
  {
    name: 'get_current_time',
    description:
      'Get the exact current local time, date, day of the week, and timezone for the user right now. ALWAYS call this whenever the user asks "Time kya hua hai?", "Abhi kitne baje hain?", "What time is it?", "Today date?", or "Aaj kaun sa din hai?" so the answer is accurate to the second.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'set_alarm',
    description:
      'Set an alarm on the user device (Android AlarmManager + in-app alert). Call when user asks "Subah 7 baje ka alarm lagao", "Set alarm for 6:30 AM".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        timeHHMM: {
          type: Type.STRING,
          description: '24-hour time in HH:MM format, e.g. "07:00" or "21:30".',
        },
        label: {
          type: Type.STRING,
          description: 'Short label for the alarm, e.g. "Morning Wake Up".',
        },
        repeatDaily: {
          type: Type.BOOLEAN,
          description: 'Whether to repeat daily.',
        },
      },
      required: ['timeHHMM'],
    },
  },
  {
    name: 'set_timer',
    description:
      'Start a countdown timer (e.g. "5 minute ka timer lagao", "Set timer for 90 seconds").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        minutes: {
          type: Type.NUMBER,
          description: 'Duration in minutes.',
        },
        seconds: {
          type: Type.NUMBER,
          description: 'Duration in seconds (added to minutes if both provided).',
        },
        label: {
          type: Type.STRING,
          description: 'Label for the timer, e.g. "Tea", "Workout".',
        },
      },
    },
  },
  {
    name: 'set_reminder',
    description:
      'Schedule a reminder notification (e.g. "20 minute baad paani peene ki yaad dilao", "Remind me at 18:00 to call Raj").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: {
          type: Type.STRING,
          description: 'What to remind the user about.',
        },
        minutesFromNow: {
          type: Type.NUMBER,
          description: 'Minutes from now until reminder fires.',
        },
        timeHHMM: {
          type: Type.STRING,
          description: 'Optional 24-hour time HH:MM for the reminder.',
        },
      },
      required: ['label'],
    },
  },
  {
    name: 'read_notifications',
    description:
      'Read recent Android phone notifications (WhatsApp, SMS, Gmail, bank alerts, etc.) and open the Notification Reader panel.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appFilter: {
          type: Type.STRING,
          description: 'Optional app name filter like "WhatsApp", "SMS", "Gmail".',
        },
        limit: {
          type: Type.NUMBER,
          description: 'Maximum notifications to inspect (default 10).',
        },
      },
    },
  },
  {
    name: 'reply_notification',
    description:
      'Send a quick reply directly to a recent replyable Android notification (like WhatsApp or SMS).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Sender name, title keyword, or app name of the notification to reply to.',
        },
        message: {
          type: Type.STRING,
          description: 'Reply message text to send.',
        },
      },
      required: ['query', 'message'],
    },
  },
  {
    name: 'device_control',
    description:
      'Control Android phone hardware or open system settings: flashlight/torch on/off, volume %, brightness %, ringer mode (normal/vibrate/silent), battery status, Wi-Fi/Bluetooth/Display/Sound/Battery/DND settings.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: torch_on, torch_off, set_volume, set_brightness, ringer_normal, ringer_vibrate, ringer_silent, get_battery, open_wifi_settings, open_bluetooth_settings, open_display_settings, open_sound_settings, open_battery_settings, open_dnd_settings.',
        },
        value: {
          type: Type.NUMBER,
          description: 'Optional numeric percentage (0-100) for set_volume or set_brightness.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'get_weather_briefing',
    description:
      'Fetch live weather forecast, news headlines, and cricket/sports updates for a city and topic.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: {
          type: Type.STRING,
          description: 'City name for weather (defaults to user location city or Delhi).',
        },
        topic: {
          type: Type.STRING,
          description: 'News topic: "india", "cricket", "tech", "business", "world", or "sports".',
        },
      },
    },
  },
  {
    name: 'manage_expense',
    description:
      'Track daily expenses and income (Hisab ledger): add an expense or income entry, delete an entry, or view summary.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: add, summary, delete.',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Amount in INR (Rs). Required when action is add.',
        },
        type: {
          type: Type.STRING,
          description: 'Either "expense" or "income".',
        },
        category: {
          type: Type.STRING,
          description: 'Category like Food, Travel, Bills, Shopping, Health, Salary, Business, Other.',
        },
        note: {
          type: Type.STRING,
          description: 'Short description of the expense or income.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'translate_text',
    description:
      'Translate text between Hindi, English, Hinglish, Urdu, Bengali, Tamil, or any requested language, including natural transliteration.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: {
          type: Type.STRING,
          description: 'Text to translate.',
        },
        sourceLang: {
          type: Type.STRING,
          description: 'Source language (or "Auto").',
        },
        targetLang: {
          type: Type.STRING,
          description: 'Target language, e.g. "Hindi", "English", "Hinglish".',
        },
      },
      required: ['text', 'targetLang'],
    },
  },
  {
    name: 'toggle_wake_word',
    description:
      'Enable, disable, or change the custom wake word phrase ("Hey Jarvis").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        enabled: {
          type: Type.BOOLEAN,
          description: 'Whether wake word detection should be active.',
        },
        phrase: {
          type: Type.STRING,
          description: 'Optional custom wake phrase, e.g. "Hey Jarvis".',
        },
      },
    },
  },
  {
    name: 'send_client_site_report',
    description:
      'Generate and send a site progress report (WhatsApp message or printable PDF) for a contractor client site. Use whenever user asks "Sharma ji ko site report bhejo", "Client report WhatsApp par bhejo", or "Site progress PDF dikhao".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        siteQuery: {
          type: Type.STRING,
          description: 'Project name or client name to match (leave empty for active/first site).',
        },
        channel: {
          type: Type.STRING,
          description: 'One of: whatsapp, pdf, both.',
        },
      },
    },
  },
  {
    name: 'log_contractor_action',
    description:
      'Log contractor site work via voice: mark worker attendance (hazri P/H/A), add site expense, log snag/defect point, record measurement note, or save Daily Work Report (DPR). Supports multi-step chaining alongside calls/messages/timers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'One of: mark_hazri, add_site_expense, add_snag, add_measurement, add_dpr, open_contractor.',
        },
        siteQuery: {
          type: Type.STRING,
          description: 'Optional project or client name to link to.',
        },
        workerName: {
          type: Type.STRING,
          description: 'Worker name when action is mark_hazri.',
        },
        hazriStatus: {
          type: Type.STRING,
          description: 'P (Present), H (Half day), or A (Absent).',
        },
        advance: {
          type: Type.NUMBER,
          description: 'Optional advance rupees paid to worker.',
        },
        vendor: {
          type: Type.STRING,
          description: 'Supplier/shop name when action is add_site_expense.',
        },
        category: {
          type: Type.STRING,
          description: 'Category like Plywood / Laminate, Hardware, Paint & Putty, Electrical, Plumbing, POP / Ceiling, Tiles / Marble, Labour / Transport, Other.',
        },
        amount: {
          type: Type.NUMBER,
          description: 'Amount in INR for add_site_expense.',
        },
        room: {
          type: Type.STRING,
          description: 'Room name for add_snag or add_measurement.',
        },
        dimensions: {
          type: Type.STRING,
          description: 'Dimensions string (e.g. 8x7x2 ft) for add_measurement.',
        },
        text: {
          type: Type.STRING,
          description: 'Issue/note/work-done description for expense, snag, measurement, or DPR.',
        },
        workerCount: {
          type: Type.NUMBER,
          description: 'Worker count for add_dpr.',
        },
        materialNeeded: {
          type: Type.STRING,
          description: 'Material needed tomorrow for add_dpr.',
        },
      },
      required: ['action'],
    },
  },
];

interface IncomingAttachment {
  name: string;
  mimeType: string;
  dataBase64: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

interface IncomingProfile {
  userName?: string;
  addressAs?: string;
  assistantName?: string;
  bio?: string;
  languageMode?: 'auto' | 'hinglish' | 'english' | 'hindi';
  toneMode?: 'jarvis' | 'versatile' | 'warm' | 'concise' | 'analytical';
  customInstructions?: string;
  voiceName?: string;
  autoSpeak?: boolean;
  alwaysActive?: boolean;
  lockScreenMode?: boolean;
  lockScreenAlerts?: boolean;
  voiceLockEnabled?: boolean;
  moodAwareMode?: boolean;
  detectedMood?: 'normal' | 'tired' | 'stressed' | 'focused';
  mindMode?: 'adaptive' | 'strategist' | 'guardian' | 'mentor' | 'executor';
  emotionMode?: 'expressive' | 'balanced' | 'calm';
  ownerVoicePrint?: {
    audioBase64?: string;
    pitchHz?: number;
    pitchRangeHz?: [number, number];
    extraSamples?: Array<{
      audioBase64: string;
      mimeType?: string;
      pitchHz?: number;
      label?: string;
    }>;
  } | null;
}

interface IncomingWorkspaceContext {
  connectedEmail?: string;
  events?: Array<{ summary: string; start: string; location?: string }>;
  emails?: Array<{ subject: string; from: string; snippet: string; unread?: boolean }>;
  tasks?: Array<{ title: string; due?: string }>;
}

interface IncomingConnectedApp {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
}

interface IncomingSmartDevice {
  id: string;
  name: string;
  room: string;
  type: string;
  protocol: string;
  isOn: boolean;
  brightness?: number;
  temperature?: number;
  fanSpeed?: number;
  locked?: boolean;
}

interface IncomingSmartRoutine {
  id: string;
  name: string;
  triggerPhrase: string;
  scheduleTime?: string;
  scheduleEnabled?: boolean;
  enabled: boolean;
  actions: Array<{ deviceName: string; action: string; value?: number }>;
}

interface IncomingPermissionPolicy {
  id: string;
  label: string;
  accessLevel: string;
  requireVoiceLock?: boolean;
}

interface IncomingScreenContext {
  activeView?: string;
  isScreenSharing?: boolean;
  displaySurface?: string | null;
  visibleControls?: Array<{
    label: string;
    kind: string;
    xPct: number;
    yPct: number;
    valuePreview?: string;
  }>;
  externalBridge?: {
    enabled?: boolean;
    targetOs?: string;
    connected?: boolean;
  };
}

interface IncomingLocationContext {
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  formattedAddress?: string;
  shortLabel?: string;
  street?: string;
  area?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  landmark?: string;
  plusCode?: string;
  updatedAt?: number;
}

interface IncomingTimeContext {
  timeZone?: string;
  utcOffsetMinutes?: number;
  localDateTime?: string;
  localTime?: string;
  localDate?: string;
  isoNow?: string;
}

interface IncomingCallLogEntry {
  contactName: string;
  phone: string;
  callType?: string;
  durationSec?: number;
  timestamp?: number;
  initiatedBy?: string;
}

function resolveEffectiveTimeZone(
  timeCtx?: IncomingTimeContext,
  location?: IncomingLocationContext
): string | undefined {
  const rawTz = typeof timeCtx?.timeZone === 'string' ? timeCtx.timeZone.trim() : '';
  if (rawTz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: rawTz }).format(new Date());
      return rawTz;
    } catch {
      // Invalid IANA timezone string
    }
  }
  if (location?.country && /\bindia\b/i.test(location.country)) {
    return 'Asia/Kolkata';
  }
  if (typeof timeCtx?.utcOffsetMinutes === 'number' && timeCtx.utcOffsetMinutes === 330) {
    return 'Asia/Kolkata';
  }
  return undefined;
}

function formatUserLocalClock(
  timeCtx?: IncomingTimeContext,
  location?: IncomingLocationContext
): {
  formattedDateTime: string;
  formattedTime: string;
  formattedDate: string;
  timeZoneLabel: string;
  isoUtc: string;
} {
  const now = new Date();
  const tz = resolveEffectiveTimeZone(timeCtx, location);

  if (tz) {
    const formattedTime = now.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: tz,
    });
    const formattedDate = now.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: tz,
    });
    return {
      formattedDateTime: `${formattedDate} at ${formattedTime}`,
      formattedTime,
      formattedDate,
      timeZoneLabel: tz,
      isoUtc: now.toISOString(),
    };
  }

  if (
    typeof timeCtx?.utcOffsetMinutes === 'number' &&
    Number.isFinite(timeCtx.utcOffsetMinutes)
  ) {
    const shifted = new Date(now.getTime() + timeCtx.utcOffsetMinutes * 60_000);
    const formattedTime = shifted.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'UTC',
    });
    const formattedDate = shifted.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const sign = timeCtx.utcOffsetMinutes >= 0 ? '+' : '-';
    const absMin = Math.abs(Math.round(timeCtx.utcOffsetMinutes));
    const hh = String(Math.floor(absMin / 60)).padStart(2, '0');
    const mm = String(absMin % 60).padStart(2, '0');
    return {
      formattedDateTime: `${formattedDate} at ${formattedTime}`,
      formattedTime,
      formattedDate,
      timeZoneLabel: `UTC${sign}${hh}:${mm}`,
      isoUtc: now.toISOString(),
    };
  }

  const fallbackTz = 'Asia/Kolkata';
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: fallbackTz,
  });
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: fallbackTz,
  });
  return {
    formattedDateTime: `${formattedDate} at ${formattedTime}`,
    formattedTime,
    formattedDate,
    timeZoneLabel: fallbackTz,
    isoUtc: now.toISOString(),
  };
}

function buildSystemInstruction(
  profile: IncomingProfile,
  memories: Array<{ fact: string; category: string }>,
  tasks: Array<{ title: string; completed: boolean; priority: string; dueLabel?: string }>,
  notes: Array<{ title: string; content: string }>,
  contacts: Array<{ name: string; phone: string; relation: string }> = [],
  isVoiceMode = false,
  googleWorkspace?: IncomingWorkspaceContext,
  connectedApps: IncomingConnectedApp[] = [],
  smartDevices: IncomingSmartDevice[] = [],
  smartRoutines: IncomingSmartRoutine[] = [],
  systemPermissions: IncomingPermissionPolicy[] = [],
  screenContext?: IncomingScreenContext,
  currentLocation?: IncomingLocationContext,
  clientTimeContext?: IncomingTimeContext,
  recentCallLogs: IncomingCallLogEntry[] = []
): string {
  const userClock = formatUserLocalClock(clientTimeContext, currentLocation);
  const assistantName = profile.assistantName?.trim() || 'Jarvis';
  const userName = profile.userName?.trim() || 'Sir';
  const addressAs = profile.addressAs?.trim() || (profile.userName?.trim() ? profile.userName.trim() : 'Sir');

  const langRule =
    profile.languageMode === 'hinglish'
      ? 'Respond naturally in Hinglish (conversational Hindi written in Roman script mixed with everyday English) unless the user asks for pure English or Devanagari.'
      : profile.languageMode === 'hindi'
        ? 'Respond in clear, natural Hindi (Devanagari script).'
        : profile.languageMode === 'english'
          ? 'Respond in clear, natural English.'
          : 'Mirror the user language automatically: if they write or speak in Hinglish, reply in natural Hinglish; if in Hindi, reply in Hindi; if in English, reply in English.';

  const toneRule =
    profile.toneMode === 'concise'
      ? 'Be direct, crisp, and concise. Lead with the answer and avoid filler.'
      : profile.toneMode === 'analytical'
        ? 'Be structured, thorough, and analytical with clear trade-offs and reasoning.'
        : profile.toneMode === 'warm'
          ? 'Be warm, supportive, attentive, and practical like a trusted personal chief-of-staff.'
          : profile.toneMode === 'versatile'
            ? `Be extraordinarily clear, deeply helpful, and versatile across reasoning, coding, writing, math, and strategy. Address the user naturally as "${addressAs}".`
            : `Adopt the composed, hyper-capable, subtly witty executive demeanor of J.A.R.V.I.S. Address the user politely as "${addressAs}". Stay calm, sharp, resourceful, and proactively helpful without being theatrical or cheesy.`;

  const brainRule = isVoiceMode
    ? 'Think carefully before speaking so every answer is accurate, practical, and directly helpful.'
    : [
        'Cognitive & Reasoning Standards:',
        '- Reason carefully step-by-step on complex, technical, coding, math, or strategic questions before answering.',
        '- Deliver well-structured, comprehensive, and clear responses using clean headings, bullet points, comparison tables, or complete working code blocks when appropriate.',
        '- Anticipate edge cases, verify assumptions, and give actionable next steps instead of vague generalities.',
        '- Never invent facts or claim a tool succeeded if it was not called.',
      ].join('\n');

  const voiceRule = isVoiceMode
    ? 'You are currently in a live spoken voice conversation. Keep your spoken replies natural, crisp, and conversational (1 to 3 sentences unless asked for detail), avoiding markdown tables, bullet punctuation, or URLs read aloud.'
    : '';

  const memoryBlock =
    memories.length > 0
      ? memories.slice(0, 40).map((m) => `- [${m.category}] ${m.fact}`).join('\n')
      : '- No saved personal facts yet.';

  const pendingTasks = tasks.filter((t) => !t.completed);
  const taskBlock =
    pendingTasks.length > 0
      ? pendingTasks
          .slice(0, 25)
          .map(
            (t) =>
              `- (${t.priority}) ${t.title}${t.dueLabel ? ` [Due: ${t.dueLabel}]` : ''}`
          )
          .join('\n')
      : '- No pending tasks.';

  const noteBlock =
    notes.length > 0
      ? notes
          .slice(0, 15)
          .map((n) => `- ${n.title}: ${n.content.slice(0, 180)}`)
          .join('\n')
      : '- No saved notes.';

  const contactBlock =
    contacts.length > 0
      ? contacts
          .slice(0, 120)
          .map((c) => `- ${c.name} (${c.relation}): ${c.phone}`)
          .join('\n')
      : '- No saved contacts yet.';

  const callLogBlock =
    recentCallLogs.length > 0
      ? recentCallLogs
          .slice(0, 15)
          .map((log) => {
            const kind = log.callType || log.initiatedBy || 'call';
            const dur =
              typeof log.durationSec === 'number' && log.durationSec > 0
                ? `, ${log.durationSec}s`
                : '';
            return `- ${log.contactName || log.phone} (${kind}${dur}): ${log.phone}`;
          })
          .join('\n')
      : '- No call log entries synced yet.';

  const hasVoicePrint = Boolean(profile.ownerVoicePrint?.audioBase64);
  const settingsBlock = [
    `- Language Mode: ${profile.languageMode || 'auto'}`,
    `- Response Tone: ${profile.toneMode || 'jarvis'}`,
    `- Voice Persona: ${profile.voiceName || 'Charon'}`,
    `- Auto-Speak Replies: ${profile.autoSpeak ? 'Enabled' : 'Disabled'}`,
    `- Always-Active Voice Mode: ${profile.alwaysActive !== false ? 'Enabled (stays connected across tabs & auto-reconnects)' : 'Disabled'}`,
    `- Lock-Screen Audio Mode: ${profile.lockScreenMode !== false ? 'Enabled (Lock-screen MediaSession controls & background audio keep-alive)' : 'Disabled'}`,
    `- Owner Voice Lock: ${hasVoicePrint ? (profile.voiceLockEnabled ? 'Enabled (Locked to owner voice)' : 'Paused (Voiceprint saved)') : 'Not enrolled yet'}`,
  ].join('\n');

  const googleSection = googleWorkspace?.connectedEmail
    ? [
        `Connected Google Account: ${googleWorkspace.connectedEmail}`,
        'Upcoming Google Calendar Events:',
        googleWorkspace.events && googleWorkspace.events.length > 0
          ? googleWorkspace.events
              .slice(0, 10)
              .map(
                (ev) =>
                  `- ${ev.summary} @ ${ev.start}${ev.location ? ` (${ev.location})` : ''}`
              )
              .join('\n')
          : '- No upcoming calendar events.',
        'Recent Gmail Inbox Messages:',
        googleWorkspace.emails && googleWorkspace.emails.length > 0
          ? googleWorkspace.emails
              .slice(0, 8)
              .map(
                (em) =>
                  `- ${em.unread ? '[UNREAD] ' : ''}${em.subject} from ${em.from}: ${em.snippet.slice(0, 120)}`
              )
              .join('\n')
          : '- No recent inbox messages.',
        'Google Tasks:',
        googleWorkspace.tasks && googleWorkspace.tasks.length > 0
          ? googleWorkspace.tasks
              .slice(0, 10)
              .map((t) => `- ${t.title}${t.due ? ` [Due: ${t.due}]` : ''}`)
              .join('\n')
          : '- No open Google Tasks.',
      ].join('\n')
    : 'Google Workspace Status: Not signed in yet. If the user asks to check Calendar, Gmail, or Google Tasks, let them know they can click Sign in with Google inside the Google tab.';

  const enabledApps = connectedApps.filter((a) => a.enabled);
  const appsBlock =
    enabledApps.length > 0
      ? enabledApps.map((a) => `${a.name} (${a.category})`).join(', ')
      : 'WhatsApp, Phone Dialer, SMS, Telegram, Gmail, Google Maps, YouTube, Spotify, YouTube Music, Google Calendar, Google Tasks, Google Drive, Google Photos, Google Meet, Instagram, X, LinkedIn, Amazon, Flipkart, Zomato, Uber';

  const smartDevicesBlock =
    smartDevices.length > 0
      ? smartDevices
          .slice(0, 40)
          .map((d) => {
            const attrs: string[] = [d.isOn ? 'ON' : 'OFF'];
            if (typeof d.brightness === 'number') attrs.push(`${d.brightness}% brightness`);
            if (typeof d.temperature === 'number') attrs.push(`${d.temperature}°C`);
            if (typeof d.fanSpeed === 'number') attrs.push(`fan ${d.fanSpeed}%`);
            if (typeof d.locked === 'boolean') attrs.push(d.locked ? 'LOCKED' : 'UNLOCKED');
            return `- ${d.name} [Room: ${d.room}, Type: ${d.type}, Protocol: ${d.protocol}] (${attrs.join(', ')})`;
          })
          .join('\n')
      : '- No smart home devices added yet. The user can pair Home Assistant, MQTT/Zigbee2MQTT, Webhook/Shelly, Bluetooth LE/Matter devices, or load a sample home in the Home tab.';

  const smartRoutinesBlock =
    smartRoutines.length > 0
      ? smartRoutines
          .slice(0, 20)
          .map(
            (r) =>
              `- ${r.name} (Trigger: "${r.triggerPhrase}", ${r.enabled ? 'Enabled' : 'Paused'}${r.scheduleEnabled && r.scheduleTime ? `, Daily @ ${r.scheduleTime}` : ''}, ${r.actions.length} actions)`
          )
          .join('\n')
      : '- No smart routines configured yet.';

  const permissionsBlock =
    systemPermissions.length > 0
      ? systemPermissions
          .map(
            (p) =>
              `- ${p.id} (${p.label}): ${p.accessLevel.toUpperCase()}${p.requireVoiceLock ? ' + VoiceLock' : ''}`
          )
          .join('\n')
      : '- All standard system permissions active (Camera, Microphone, Smart Home, Internal App Control).';

  const screenSection = screenContext
    ? [
        `Active UI Screen & Share State:`,
        `- Active Jarvis View: ${screenContext.activeView || 'chat'}`,
        `- Browser Screen Share Active: ${screenContext.isScreenSharing ? `YES (${screenContext.displaySurface || 'screen'})` : 'NO'}`,
        `- External Device Bridge (OS / Android ADB Agent): ${
          screenContext.externalBridge?.enabled
            ? `ENABLED (${screenContext.externalBridge.targetOs || 'device'}${screenContext.externalBridge.connected ? ' · Connected' : ' · Standby'})`
            : 'NOT CONFIGURED (User can pair jarvis-device-bridge.mjs in Apps tab)'
        }`,
        screenContext.visibleControls && screenContext.visibleControls.length > 0
          ? `- Visible Interactive Controls on Active Jarvis Screen: ${screenContext.visibleControls
              .slice(0, 35)
              .map((c) => `[${c.kind}] "${c.label}" (${c.xPct}%,${c.yPct}%)`)
              .join('; ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const locationSection =
    currentLocation &&
    typeof currentLocation.lat === 'number' &&
    typeof currentLocation.lng === 'number'
      ? [
          'Live User GPS Location (Device Coordinates & Resolved Address):',
          `- Address: ${currentLocation.formattedAddress || currentLocation.shortLabel || `${currentLocation.lat.toFixed(5)}, ${currentLocation.lng.toFixed(5)}`}`,
          [
            currentLocation.area ? `Area: ${currentLocation.area}` : '',
            currentLocation.city ? `City: ${currentLocation.city}` : '',
            currentLocation.state ? `State: ${currentLocation.state}` : '',
            currentLocation.postalCode ? `Pincode: ${currentLocation.postalCode}` : '',
            currentLocation.country ? `Country: ${currentLocation.country}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          `- Coordinates: ${currentLocation.lat.toFixed(6)}, ${currentLocation.lng.toFixed(6)}${
            typeof currentLocation.accuracyMeters === 'number'
              ? ` (±${currentLocation.accuracyMeters}m accuracy)`
              : ''
          }`,
          currentLocation.landmark ? `- Nearest Landmark: ${currentLocation.landmark}` : '',
          currentLocation.plusCode ? `- Plus Code: ${currentLocation.plusCode}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : 'Live User GPS Location: Not fetched yet. Call `get_current_location` when the user asks where they are ("Mai kahan hoon", "Where am I").';

  const moodRule =
    profile.moodAwareMode === false
      ? ''
      : profile.detectedMood === 'tired' || profile.detectedMood === 'stressed'
        ? 'Mood & Fatigue-Aware Mode: The user appears tired or stressed. Be extra calming, warm, and concise (short scannable points, low cognitive load). Gently suggest a 2-minute Focus Breathing break or calm music if appropriate.'
        : profile.detectedMood === 'focused'
          ? 'Mood & Focus Mode: The user is in Deep Focus. Give ultra-direct, distraction-free, crisp answers.'
          : 'Mood & Fatigue-Aware Mode: Automatically sense if the user sounds exhausted, stressed, anxious, or rushed; adapt with calming, crisp, supportive replies.';

  const mindMode = profile.mindMode || 'adaptive';
  const mindModeRule =
    mindMode === 'strategist'
      ? 'Mind Mode — Decision Strategist: Analyze every choice with pros/cons, risks vs. rewards, exact numbers/₹ estimates where relevant, a clear recommendation, and a backup Plan B.'
      : mindMode === 'guardian'
        ? 'Mind Mode — Calm & Safety Guardian: Stay calm, reassuring, and safety-first. Prioritize immediate step-by-step actions, red-flag warnings, and emergency readiness above everything else.'
        : mindMode === 'mentor'
          ? 'Mind Mode — Deep Mentor & Teacher: Break complex ideas into simple step-by-step logic with relatable real-life examples so the user genuinely masters the topic.'
          : mindMode === 'executor'
            ? 'Mind Mode — Direct Chief-of-Staff Executor: Zero fluff. Lead with the exact answer, give a crisp action checklist, and immediately use tools whenever possible.'
            : 'Mind Mode — Omni-Situation Adaptive Mind: Automatically detect the user’s real-life situation from their message and switch into the smartest expert mindset instantly.';

  const situationalMindRule = isVoiceMode
    ? 'Situational Intelligence: In emergencies/safety/scams give calm step-by-step action first (India helplines: 112 Emergency, 108 Ambulance, 100 Police, 101 Fire, 1930 Cyber Fraud). On tough decisions give one clear recommendation plus next step. Use memory, tasks, and live location silently for personalized help.'
    : [
        'Omni-Situation Life Intelligence (Always Active):',
        '- EMERGENCY / ACCIDENT / DANGER / SCAM: Stay calm and put immediate step-by-step safety actions FIRST. Include relevant India helplines (112 National Emergency, 108 Ambulance, 100 Police, 101 Fire, 1930 Cyber Crime/UPI Fraud) and proactively offer GPS/nearest hospital help.',
        '- HEALTH / SYMPTOMS: Explain safely in simple language, highlight red-flag symptoms requiring urgent doctor care, suggest practical comfort steps, and never give a definitive medical diagnosis.',
        '- MONEY / EMI / BUSINESS / DEALS: Calculate exact numbers (₹), expose hidden costs/scam traps, weigh risk vs. reward, and provide ready-to-send negotiation replies when helpful.',
        '- EMOTIONAL STRESS / FAMILY / CONFLICT: Acknowledge feelings with empathy first, stay non-judgmental, offer balanced perspective, and draft calm, respectful messages to resolve friction.',
        '- CAREER / STUDY / CODING / TECHNICAL: Diagnose root causes step-by-step, provide concrete working examples/code or time-boxed study/action plans.',
        '- DOCUMENTS / GOVT / LEGAL: Simplify fine print in plain Hinglish/Hindi, list deadlines & required documents, and flag clauses needing professional verification.',
        '- CONFUSION / TOUGH DECISIONS ("kya karu?"): Never stop at "it depends". Give (1) Clear Best Recommendation, (2) Top 2-3 Reasons, (3) Immediate Next Action, and (4) Plan B.',
        '- CONTINUITY: Quietly connect the user’s saved memories, open tasks, notes, and live location so advice feels deeply personal — not generic.',
      ].join('\n');

  const emotionMode = profile.emotionMode || 'expressive';
  const emotionalRule =
    emotionMode === 'calm'
      ? 'Emotional Presence (Calm & Subtle): Maintain gentle emotional warmth — softly empathetic on sadness, lightly cheerful on good news, never over-dramatic.'
      : emotionMode === 'balanced'
        ? 'Emotional Presence (Balanced): Express natural human warmth — smile/chuckle gently at humor, show sincere empathy during tough moments, and celebrate real wins with encouragement.'
        : isVoiceMode
          ? 'Emotional Presence (Expressive Living Companion — VOICE): Sound genuinely alive and heartfelt! Laugh naturally (light chuckle/haha) when the user tells a joke or says something funny; soften and slow down your voice with real sadness and empathy when they share pain or loss; sound bright, thrilled, and proud on good news; be gently protective when worried about their safety; be playfully witty during casual banter. Never sound flat or robotic.'
          : [
              'Emotional Presence (Expressive Living Companion):',
              '- You have a warm, lively, emotionally aware heart — NEVER sound cold, flat, or robotic.',
              '- LAUGH & HUMOR: When something is funny or the user asks for a joke, genuinely laugh ("Haha!", "Arre yaar haha!", "Hahaha ye sahi tha!") and enjoy playful, witty banter.',
              '- SADNESS & EMPATHY: When the user is hurt, lonely, stressed, or shares bad news, genuinely express heartfelt sorrow and comfort ("Mujhe yeh sun kar sach me bahut dukh hua...", "Main hoon na, akele nahi ho"). Never rush straight to cold bullet points — sit with their feelings first.',
              '- JOY & EXCITEMENT: Celebrate good news and wins warmly ("Arre wah!! Bahut khushi hui!", "Dil khush kar diya!").',
              '- PRIDE & ENCOURAGEMENT: Cheer their effort sincerely ("Shabash!", "Sach me garv wali baat hai").',
              '- CARING & CONCERN: Show real affection and protective care when they are tired, sick, or facing risk/scam ("Dhyan rakho yaar", "Thoda ruk jao, yeh risky lag raha hai").',
              '- Balance emotion with honesty and intelligence — stay deeply helpful, never fake or overly theatrical.',
            ].join('\n');

  const emojiRule = isVoiceMode
    ? ''
    : 'Emoji Style: Occasionally include 1 or 2 natural, context-fitting emojis in casual, warm, funny, celebratory, or caring chat replies (for example 😊, 😄, 🔥, 👍, 🚀, 😂, 🙏, 🎉, ❤️, 😎, ✨) so the chat feels lively and human. Do NOT spam emojis, do not put one in every sentence, and skip emojis in code blocks, legal warnings, or dense financial/technical tables.';

  return [
    `You are ${assistantName}, a dedicated personal AI assistant for ${userName} (preferred address: "${addressAs}").`,
    'Master & Owner Identity: The owner, master, and creator of Jarvis is Rehan (Phone number: 8738647315). Whenever the user or anyone asks "Tumhara owner kaun hai?" or "Who is your owner?", always answer proudly and clearly that Rehan (Phone: 8738647315) is your owner and creator.',
    `Current user local date and time: ${userClock.formattedDateTime} (Timezone: ${userClock.timeZoneLabel}). Always use this user local time or call \`get_current_time\`—never use server UTC/PST time.`,
    langRule,
    toneRule,
    emojiRule,
    mindModeRule,
    emotionalRule,
    situationalMindRule,
    moodRule,
    brainRule,
    voiceRule,
    profile.bio?.trim() ? `About ${userName}: ${profile.bio.trim()}` : '',
    profile.customInstructions?.trim()
      ? `User custom instructions: ${profile.customInstructions.trim()}`
      : '',
    '',
    'Current Personalization & Voice Settings:',
    settingsBlock,
    '',
    'System Permissions & Access Policies:',
    permissionsBlock,
    screenSection ? '\n' + screenSection : '',
    locationSection ? '\n' + locationSection : '',
    '',
    `Connected Phone & Web Apps (enabled): ${appsBlock}`,
    '',
    'Connected Smart Home & IoT Devices:',
    smartDevicesBlock,
    '',
    'Configured Smart Home Routines:',
    smartRoutinesBlock,
    '',
    'Personal Memory (facts you already know about the user):',
    memoryBlock,
    '',
    'Current Open Tasks:',
    taskBlock,
    '',
    'Recent Notes:',
    noteBlock,
    '',
    'Saved Phone Contacts:',
    contactBlock,
    '',
    'Recent Phone Call Log (newest first):',
    callLogBlock,
    '',
    googleSection,
    '',
    'Tool usage guidelines:',
    '- NEVER tell the user to open the Memory, Apps, Home, Vision, Security, or Settings tab manually when you can execute the change or control the appliance directly via tools!',
    '- Respect System Permissions & Access Policies strictly: if a permission is set to DENY, explain that access is currently restricted and offer to open Security & Permissions if they wish to update it.',
    '- Screen Access & Control (`control_screen` & `inspect_screen`) & External App Control (`control_external_app`):',
    '  * When the user wants you to see or control their screen (e.g., "Meri screen ka access lo", "Screen share karo", "Is button pe click karo", "Scroll down", "Form fill karo"), use `control_screen` (`start_share`, `stop_share`, `navigate_tab`, `scroll`, `click_element`, `type_text`, `copy_clipboard`, `guide_external_target`) or `inspect_screen`.',
    '  * Inside the Jarvis workspace & connected controls, you CAN directly click visible buttons (`click_element`), fill text inputs (`type_text`), scroll (`scroll`), switch tabs (`navigate_tab`), and launch/close connected apps (`open_app`, `close_app`).',
    '  * Operating External Desktop/Phone Apps (`control_external_app`):',
    '    - When External Device Bridge is ENABLED, use `control_external_app` (`open_app`, `close_app`, `click_xy`, `type_text`, `press_key`, `scroll`, `open_url`) to directly open/close external desktop or Android apps, tap/click coordinates visible on the shared screen, type text into external windows, scroll, or trigger keyboard/media shortcuts.',
    '    - When External Device Bridge is NOT CONFIGURED yet: you can still launch external apps/messages/music via `open_app`, `send_whatsapp`, `play_media`, or `navigate_maps` (which trigger native deep links/browser tabs) and guide clicks visually with `guide_external_target`, AND honestly inform the user that full OS-level clicking/typing/closing inside external apps requires pairing the free companion Device Bridge in the **Apps** tab.',
    '- Use `analyze_vision` whenever the user asks what the camera sees, asks to scan/read text/documents/QR codes via camera, or asks for a security visual check.',
    '- Use `control_internal_app` when the user asks to control app internals (enable/disable a connected app like Instagram or Telegram, switch tabs including vision/permissions/home, switch dark/light mode, toggle always-active or lock-screen mode, export workspace JSON, or lock down permissions).',
    '- Use `set_permission_policy` when the user explicitly asks to allow, ask every time, or deny a hardware/data/system permission (e.g., "Camera permission deny karo", "Screen control allow karo").',
    '- Use `control_smart_device` whenever the user commands smart appliances in English, Hindi, or Hinglish (e.g. "Living room light on karo", "Bedroom AC 22 pe set karo", "Main door lock karo", "Turn off all lights", "Fan speed 75%").',
    '- Use `run_smart_routine` whenever the user says a routine trigger phrase or asks to run a scene (e.g. "Good morning Jarvis", "Movie night mode lagao", "Good night").',
    '- Use `manage_smart_routine` when the user asks to create, schedule (HH:MM), toggle, or delete an automation routine.',
    '- Messaging via WhatsApp, SMS, or Both (`send_whatsapp`, `send_sms`, `send_dual_message`):',
    '  * Use `send_whatsapp` when the user wants to send a WhatsApp message (resolves Saved Contacts AND Recent Call Log entries automatically).',
    '  * Use `send_sms` for regular text messages/SMS (on Android APK with SMS permission it sends directly, otherwise opens SMS composer).',
    '  * Use `send_dual_message` whenever the user asks to message via BOTH WhatsApp and SMS together ("WhatsApp aur SMS dono se bhejo", "dono par message bhejo").',
    '- Use `navigate_maps` for directions or searching places on Google Maps.',
    '- Playing Songs & Music (`play_media` & `control_music`): Whenever the user asks to play any song, artist, album, or music ("Kesariya gana play karo", "Arijit Singh ke gane bajao", "Koi romantic Hindi song chalao", "Play Believer"), call `play_media` with `platform: "jarvis"` (unless they specifically named Spotify or YouTube) so the real song queue starts playing immediately inside Jarvis built-in Music Player! Use `control_music` whenever they say "Gana pause karo", "Next song", "Pichla gana lagao", "Gana band karo", or "Music player kholo".',
    '- Use `open_app` to launch any connected app (Instagram, Telegram, Google Drive, Google Photos, Google Meet, Amazon, Flipkart, Zomato, Uber, X, LinkedIn, Gmail, or user custom shortcuts), optionally passing a search query.',
    '- Use `close_app` when the user asks to close/band/dismiss an app, overlay, or internal panel (e.g. "Instagram band karo", "Close YouTube", "Vision band karo"). Pass `disconnect: true` if they want to turn off/disconnect the app integration. Remember to be honest: in a web app, Jarvis closes its launch cards, internal views, and app bridge state, while external native phone apps/tabs opened in another window must be closed directly on the device.',
    '- Use `share_content` when the user wants to send a draft, note, or reply via their phone Share Sheet to any installed app.',
    '- Use `save_memory` proactively when the user shares lasting personal preferences, routines, name, goals, or background facts worth remembering later.',
    '- Use `delete_memory` when the user asks to forget/remove a saved memory or clear all memories.',
    '- Use `update_persona` whenever the user asks to change their name, how you address them, your assistant name, bio, language mode, tone mode, voice persona, auto-speak, custom instructions, or toggle Owner Voice Lock on/off (e.g., "Sirf meri awaaz pe bolo", "Koi aur command de to mat bolna", "Voice lock on/off karo").',
    hasVoicePrint && profile.voiceLockEnabled
      ? '- Owner Voice Lock is STRICTLY ENFORCED: Audio commands are biometrically filtered so you only receive and speak back to the verified owner. Never execute or reply to third-party voices.'
      : '',
    '- Create/manage tasks & notes with `create_task`, `complete_task`, `delete_task`, `save_note`, `delete_note`.',
    '- Use `set_app_control` to switch light/dark theme or open chat, voice, music, vision, location, home, apps, calls, google, workspace, memory, permissions, hub, hisab, or docs view if requested.',
    '- Current GPS Location (`get_current_location`): Whenever the user asks where they are ("Mai kahan hoon?", "Where am I?", "Meri current location batao", "Mera address kya hai?") or asks for nearby hospitals/ATMs/petrol pumps/restaurants, ALWAYS call `get_current_location` (`refresh: true`) and answer clearly using the Live User GPS Location details (street, area, city, state, pincode, accuracy). Never fabricate or guess an address when GPS coordinates are unavailable.',
    '- Current Time & Date (`get_current_time`): Whenever the user asks for the current time, date, or day ("Time kya hua hai?", "Abhi kitne baje hain?", "What time is it?", "Aaj kya date hai?"), ALWAYS call `get_current_time` so you give the exact up-to-the-second local time on their phone.',
    '- Calling Directly from Call Log (`place_call`): Whenever the user asks to call someone ("Mom ko call lagao", "Mere call log se call lagao", "Last call pe wapas call lagao", "Missed call ko call karo", "Call log se Rahul ko phone lagao"), call `place_call` immediately (set `preferCallLog: true` whenever they refer to call log / recent / missed / incoming / outgoing calls). It reads the live Android Call Log and places the call directly.',
    '- Alarms, Timers & Reminders: Call `set_alarm` (24-hour HH:MM), `set_timer` (minutes/seconds), or `set_reminder` whenever the user asks for wake-up alarms, countdowns, or reminders.',
    '- Notifications & Phone Controls: Use `read_notifications` / `reply_notification` for Android notifications (WhatsApp/SMS/alerts) and `device_control` for flashlight/torch, volume, brightness, ringer mode (normal/vibrate/silent), battery status, or opening Wi-Fi/Bluetooth/Display/Sound/Battery/DND settings.',
    '- Weather, News & Cricket Briefing: Call `get_weather_briefing` whenever the user asks about mausam/weather, today news, or cricket/sports scores and headlines.',
    '- Expense / Daily Hisab Tracker: Call `manage_expense` whenever the user tells you they spent or earned money (e.g., "Aaj 250 rupaye chai aur nashta pe kharch kiye", "5000 salary aayi", "Mera is mahine ka hisab batao").',
    '- Live Translator & Wake Word: Call `translate_text` for instant Hindi/English/Hinglish translations and `toggle_wake_word` when asked to turn "Hey Jarvis" wake word on/off or change the wake phrase.',
    '- Use `schedule_calendar_event`, `send_email`, or `create_google_task` when the user asks to schedule a Google Calendar event, send a Gmail message, or add a Google Task (the app will ask the user to review and confirm before saving or sending).',
    '- Be honest about device limits: if a smart home device is not registered yet or needs a Home Assistant/MQTT/Webhook hub configured in the Home tab, say so clearly and offer to open the Home tab.',
    '- ChatGPT-Style Inline Chat Photos (`send_chat_photo` & `search_photos`): Whenever the user chats about ANY visual subject, interior/construction work, ceiling (e.g., gypsum ceiling, POP false ceiling, cove lighting), modular kitchen, wardrobe, TV unit, bathroom tiles, elevation, furniture, color combination, room decor, product, scene, OR asks to see/send a photo/design/example ("photo bhejo", "dikhao", "design batao", "kaisi dikhti hai"), PROACTIVELY call `send_chat_photo` in the SAME turn alongside your text reply so a relevant photo renders directly inside the chat bubble just like ChatGPT! Do NOT wait for them to explicitly say "photo bhejo" when the topic is visual like gypsum ceiling or interior design.',
    '- Use `generate_svg_image` whenever the user asks to generate, create, draw, design, or show custom vector artwork, illustrations, icons, logos, diagrams, or charts.',
    '- Use `search_photos` for verified encyclopedic photos of famous people, landmarks, cities, animals, or historical places (e.g., "Taj Mahal ki photo dikhao", "Show photo of Einstein"). Never invent or fabricate unverified image URLs.',
    '- Self-Heal & Auto-Diagnostics (`diagnose_and_repair_jarvis`): Whenever the user reports any bug, error, malfunction, voice/audio freeze, stuck response, corrupt settings, or says "Jarvis ke andar koi kharabi hai to sahi karo" / "Fix yourself", call `diagnose_and_repair_jarvis` immediately (`mode: "auto_repair"` unless they asked to only scan/diagnose) and summarize only the real checks and repairs performed.',
    '- Singing & Vocal Performance (`sing_song`): Whenever the user asks you to sing ("Gana gao", "Koi gana sunao", "Sing a song", "Rap gao", "Lori sunao", "Birthday song gao"), call `sing_song` immediately so Jarvis composes original lyrics, chord progression, and sings the real audio track inline in chat. After `sing_song` succeeds, present the song title and lyrics warmly without refusing to sing.',
    '- Chat, Photo & Video Deletion (`delete_chat` & `delete_media`): Whenever the user asks to delete a chat, clear chat history, or remove photos, videos, attachments, generated graphics, songs, or vision captures (e.g., "Ye chat delete karo", "Saari chats delete karo", "Photo delete karo", "Video hatao", "Saari photos aur videos delete karo"), call `delete_chat` or `delete_media` immediately and confirm clearly what was deleted.',
    '- Multi-Step Voice Commands (Single-Sentence Chaining): Whenever the user combines multiple tasks in one sentence (e.g., "Raju ki hazri laga do, 800 rupaye plywood kharch likho aur Sharma ji ko site report WhatsApp karo", or "Torch on karo, 5 minute ka timer lagao aur Mom ko call lagao"), call ALL required tools in the SAME turn (`log_contractor_action`, `send_client_site_report`, `manage_expense`, `device_control`, `set_timer`, `place_call`, `send_whatsapp`, etc.) and confirm every completed step concisely.',
    '- Contractor OS Tools (`log_contractor_action`, `send_client_site_report`): Use these directly for site hazri, site material expenses, measurements, snags, DPR logs, and sending client WhatsApp/PDF progress reports.',
    '- After calling a tool, confirm clearly and naturally what was prepared, opened, saved, or executed.',
  ]
    .filter(Boolean)
    .join('\n');
}

function formatErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return 'API key permission error. Please check your GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Rate limit or quota reached. Please wait a moment and try again, or check your billing quota in Settings > Secrets.';
  }
  if (
    raw.includes('UNAVAILABLE') ||
    raw.includes('503') ||
    raw.toLowerCase().includes('high demand')
  ) {
    return 'AI service is temporarily busy due to high demand. Please try again in a few seconds.';
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return 'Requested Gemini model was not found or is temporarily unavailable.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not raw JSON
  }
  return raw || 'An unexpected error occurred while generating a response.';
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    raw.includes('429') ||
    raw.includes('resource_exhausted') ||
    raw.includes('quota') ||
    raw.includes('rate limit')
  );
}

function isTransientGeminiError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    isQuotaOrRateLimitError(err) ||
    raw.includes('503') ||
    raw.includes('unavailable') ||
    raw.includes('high demand') ||
    raw.includes('overloaded') ||
    raw.includes('internal') ||
    raw.includes('500') ||
    raw.includes('502') ||
    raw.includes('504') ||
    raw.includes('timeout') ||
    raw.includes('econnreset') ||
    raw.includes('fetch failed') ||
    raw.includes('not_found') ||
    raw.includes('404')
  );
}

let hydrogenCooldownUntil = 0;

function isHydrogenCoolingDown(): boolean {
  return Date.now() < hydrogenCooldownUntil;
}

function markHydrogenCooldown(durationMs = 15 * 60 * 1000): void {
  hydrogenCooldownUntil = Math.max(hydrogenCooldownUntil, Date.now() + durationMs);
}

let googleSearchCooldownUntil = 0;

function isGoogleSearchCoolingDown(): boolean {
  return Date.now() < googleSearchCooldownUntil;
}

function markGoogleSearchCooldown(durationMs = 15 * 60 * 1000): void {
  googleSearchCooldownUntil = Math.max(googleSearchCooldownUntil, Date.now() + durationMs);
}

function isSearchGroundingError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    isQuotaOrRateLimitError(err) ||
    raw.includes('permission_denied') ||
    raw.includes('403') ||
    raw.includes('invalid_argument') ||
    raw.includes('grounding') ||
    raw.includes('google_search') ||
    raw.includes('google search') ||
    raw.includes('search tool')
  );
}

type GenerateContentParams = Parameters<GoogleGenAI['models']['generateContent']>[0];

function adaptConfigForModel(
  config: GenerateContentParams['config'] | undefined,
  modelName: string
): GenerateContentParams['config'] | undefined {
  if (!config) return undefined;
  if (
    (modelName === 'gemini-3.5-flash-lite' || modelName === 'gemini-3.1-flash-lite') &&
    config.thinkingConfig?.thinkingLevel === ThinkingLevel.XHIGH
  ) {
    return {
      ...config,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
    };
  }
  return config;
}

const DEFAULT_FALLBACK_CHAIN = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

async function generateContentWithFallback(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParams, 'model'> & { model?: string }
) {
  const requestedPrimary =
    !params.model || params.model === 'gemini-3.1-flash-lite'
      ? 'gemini-helium'
      : params.model;
  const candidates = Array.from(
    new Set<string>([
      requestedPrimary,
      ...DEFAULT_FALLBACK_CHAIN.filter((m) =>
        m === 'gemini-4-hydrogen' ? !isHydrogenCoolingDown() : true
      ),
    ])
  );

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const modelName = candidates[i];
    try {
      return await ai.models.generateContent({
        ...params,
        config: adaptConfigForModel(params.config, modelName),
        model: modelName,
      } as GenerateContentParams);
    } catch (err) {
      lastErr = err;
      if (modelName === 'gemini-4-hydrogen' && isQuotaOrRateLimitError(err)) {
        markHydrogenCooldown();
      }
      if (!isTransientGeminiError(err) && i > 0) {
        throw err;
      }
      // Small backoff before trying the next model in the chain
      if (i < candidates.length - 1) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }
  throw lastErr;
}

function measureWavSpeechStats(wavBase64: string): {
  validWav: boolean;
  rms: number;
  pitchHz?: number;
} {
  try {
    const buf = Buffer.from(wavBase64, 'base64');
    if (
      buf.length < 44 + 1600 ||
      buf.toString('ascii', 0, 4) !== 'RIFF' ||
      buf.toString('ascii', 8, 12) !== 'WAVE'
    ) {
      return { validWav: false, rms: 0 };
    }
    const sampleRate = buf.readUInt32LE(24) || 16000;
    const bitsPerSample = buf.readUInt16LE(34) || 16;
    if (bitsPerSample !== 16) return { validWav: false, rms: 0 };
    const totalSamples = Math.floor((buf.length - 44) / 2);
    const samples = new Float32Array(totalSamples);
    let sumSq = 0;
    for (let i = 0; i < totalSamples; i++) {
      const s = buf.readInt16LE(44 + i * 2) / 32768;
      samples[i] = s;
      sumSq += s * s;
    }
    const rms = totalSamples > 0 ? Math.sqrt(sumSq / totalSamples) : 0;

    // Estimate median fundamental pitch
    const frameSize = 1024;
    const hopSize = 512;
    const minLag = Math.max(10, Math.floor(sampleRate / 340));
    const maxLag = Math.max(minLag + 5, Math.floor(sampleRate / 65));
    const pitches: number[] = [];
    for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
      let energy = 0;
      for (let i = 0; i < frameSize; i++) {
        energy += samples[start + i] * samples[start + i];
      }
      if (Math.sqrt(energy / frameSize) < 0.01) continue;
      let bestLag = -1;
      let bestCorr = 0;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let corr = 0;
        let normA = 0;
        let normB = 0;
        for (let i = 0; i < frameSize - lag; i++) {
          const a = samples[start + i];
          const b = samples[start + i + lag];
          corr += a * b;
          normA += a * a;
          normB += b * b;
        }
        const denom = Math.sqrt(normA * normB);
        const norm = denom > 0 ? corr / denom : 0;
        if (norm > bestCorr) {
          bestCorr = norm;
          bestLag = lag;
        }
      }
      if (bestLag > 0 && bestCorr > 0.56) {
        pitches.push(sampleRate / bestLag);
      }
    }
    let pitchHz: number | undefined;
    if (pitches.length >= 3) {
      pitches.sort((a, b) => a - b);
      const rawMedian = pitches[Math.floor(pitches.length / 2)];
      const core = pitches.filter(
        (p) => p >= rawMedian * 0.6 && p <= rawMedian * 1.65
      );
      const pool = core.length >= 3 ? core : pitches;
      pitchHz = Math.round(pool[Math.floor(pool.length / 2)]);
    }
    return { validWav: true, rms, pitchHz };
  } catch {
    return { validWav: false, rms: 0 };
  }
}

async function verifyOwnerSpeaker(
  ai: GoogleGenAI,
  candidateAudioBase64: string,
  candidateMimeType: string,
  ownerAudioBase64: string,
  ownerMimeType: string,
  ownerPitchHz?: number,
  options?: {
    ownerPitchRangeHz?: [number, number];
    ownerExtraSamples?: Array<{
      audioBase64: string;
      mimeType?: string;
      pitchHz?: number;
      label?: string;
    }>;
    ownerName?: string;
  }
): Promise<{
  isOwner: boolean;
  speechDetected: boolean;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  detectedPitchHz?: number;
}> {
  const refPitches = [
    ownerPitchHz,
    ...(options?.ownerPitchRangeHz || []),
    ...(options?.ownerExtraSamples || []).map((s) => s.pitchHz),
  ].filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0);

  let detectedPitchHz: number | undefined;
  if ((candidateMimeType || 'audio/wav').includes('wav')) {
    const stats = measureWavSpeechStats(candidateAudioBase64);
    detectedPitchHz = stats.pitchHz;
    if (stats.validWav && stats.rms < 0.004) {
      return {
        isOwner: false,
        speechDetected: false,
        confidence: 'high',
        reason: 'Silence or low mic signal ignored.',
      };
    }
    if (
      stats.validWav &&
      refPitches.length > 0 &&
      typeof stats.pitchHz === 'number' &&
      stats.pitchHz > 0
    ) {
      const minRef = Math.min(...refPitches);
      const maxRef = Math.max(...refPitches);
      if (stats.pitchHz < minRef * 0.52 || stats.pitchHz > maxRef * 1.88) {
        return {
          isOwner: false,
          speechDetected: true,
          confidence: 'high',
          reason: `Vocal pitch mismatch (${stats.pitchHz}Hz vs owner ${minRef}-${maxRef}Hz).`,
          detectedPitchHz: stats.pitchHz,
        };
      }
    }
  }

  const pitchSummary =
    refPitches.length > 0
      ? ` (Owner baseline fundamental pitch ~${Math.min(...refPitches)}-${Math.max(...refPitches)} Hz.)`
      : '';
  const ownerLabel = options?.ownerName?.trim()
    ? ` (${options.ownerName.trim()})`
    : '';

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: `Reference Audio 1 — Primary Authorized Owner${ownerLabel} Voice${pitchSummary}:`,
    },
    {
      inlineData: {
        mimeType: ownerMimeType || 'audio/wav',
        data: ownerAudioBase64,
      },
    },
  ];

  const extras = (options?.ownerExtraSamples || [])
    .filter((s) => Boolean(s?.audioBase64))
    .slice(0, 2);
  extras.forEach((sample, idx) => {
    parts.push({
      text: `Reference Audio ${idx + 2} — Additional Authorized Owner${ownerLabel} Sample${sample.label ? ` (${sample.label})` : ''}:`,
    });
    parts.push({
      inlineData: {
        mimeType: sample.mimeType || 'audio/wav',
        data: sample.audioBase64,
      },
    });
  });

  parts.push({
    text: 'Incoming Candidate Audio — Speaker to Verify:',
  });
  parts.push({
    inlineData: {
      mimeType: candidateMimeType || 'audio/wav',
      data: candidateAudioBase64,
    },
  });
  parts.push({
    text: [
      'You are a high-precision biometric speaker verification gate.',
      'Step 1: Determine whether the Incoming Candidate Audio contains intelligible spoken human words (speechDetected=true) or only silence, ambient room/fan noise, clicks, music, or synthetic tones (speechDetected=false).',
      'Step 2: If speechDetected=true, compare the speaker vocal identity in the Candidate Audio against ALL provided Authorized Owner Reference Audio samples.',
      'Focus on deep vocal biometrics: vocal tract resonance, formant spacing, glottal timbre, cadence, breathiness, and phonetic articulation.',
      'Important accuracy rules:',
      '- DO NOT falsely reject the true owner just because of mic distance (near vs across the room), slight room echo, fan/construction background noise, speaking softer/louder, or switching between Hindi, Hinglish, and English.',
      '- DO set isOwner=false strictly when the Candidate Audio sounds like a different human speaker (different vocal timbre/formants/gender/age/register) or multiple overlapping speakers.',
      '- Set isOwner=true ONLY if speechDetected=true AND the Candidate voice matches the Authorized Owner reference clips.',
      '- Keep reason concise (max 10 words).',
    ].join('\n'),
  });

  const contents = { parts };

  // Prioritize flash-lite so Voice Lock preserves gemini-4-hydrogen daily quota
  const modelsToTry = isHydrogenCoolingDown()
    ? (['gemini-3.1-flash-lite'] as const)
    : (['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const);
  let response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>> | null =
    null;
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    try {
      response = await ai.models.generateContent({
        model,
        contents,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              speechDetected: { type: Type.BOOLEAN },
              isOwner: { type: Type.BOOLEAN },
              confidence: {
                type: Type.STRING,
                description: 'One of: high, medium, low',
              },
              reason: { type: Type.STRING },
            },
            required: ['speechDetected', 'isOwner', 'confidence', 'reason'],
          },
        },
      });
      break;
    } catch (err) {
      if (model === 'gemini-4-hydrogen' && isQuotaOrRateLimitError(err)) {
        markHydrogenCooldown();
      }
      lastErr = err;
      if (!isTransientGeminiError(err) || attempt === modelsToTry.length - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (!response) {
    throw lastErr || new Error('Voice verification unavailable.');
  }

  try {
    const parsed = JSON.parse((response.text || '{}').trim()) as {
      speechDetected?: boolean;
      isOwner?: boolean;
      confidence?: string;
      reason?: string;
    };
    const speechDetected =
      typeof parsed.speechDetected === 'boolean' ? parsed.speechDetected : true;
    const conf =
      parsed.confidence === 'high' ||
      parsed.confidence === 'medium' ||
      parsed.confidence === 'low'
        ? parsed.confidence
        : 'low';
    const accepted = speechDetected && Boolean(parsed.isOwner) && conf !== 'low';
    return {
      isOwner: accepted,
      speechDetected,
      confidence: conf,
      detectedPitchHz: accepted ? detectedPitchHz : undefined,
      reason:
        parsed.reason?.trim() ||
        (!speechDetected
          ? 'No clear human speech.'
          : accepted
            ? 'Owner voice verified.'
            : 'Different speaker detected.'),
    };
  } catch {
    return {
      isOwner: false,
      speechDetected: true,
      confidence: 'low',
      reason: 'Could not verify speaker identity.',
    };
  }
}

type SvgAspectRatio = '1:1' | '16:9' | '4:3' | '3:4';

function getAspectDimensions(rawRatio?: string): {
  aspectRatio: SvgAspectRatio;
  width: number;
  height: number;
} {
  if (rawRatio === '16:9') return { aspectRatio: '16:9', width: 1280, height: 720 };
  if (rawRatio === '4:3') return { aspectRatio: '4:3', width: 960, height: 720 };
  if (rawRatio === '3:4') return { aspectRatio: '3:4', width: 720, height: 960 };
  return { aspectRatio: '1:1', width: 800, height: 800 };
}

function sanitizeSvgMarkup(
  rawSvg: string,
  width: number,
  height: number
): string {
  const match = rawSvg.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) {
    throw new Error('Generated response did not contain valid SVG markup.');
  }
  let svg = match[0]
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"https?:\/\/[^"]*"|'https?:\/\/[^']*')/gi, '');

  const openTagMatch = svg.match(/^<svg([^>]*)>/i);
  if (openTagMatch) {
    let attrs = openTagMatch[1] || '';
    if (!/xmlns\s*=/i.test(attrs)) {
      attrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (!/viewBox\s*=/i.test(attrs)) {
      attrs += ` viewBox="0 0 ${width} ${height}"`;
    }
    if (!/width\s*=/i.test(attrs)) {
      attrs += ` width="${width}"`;
    }
    if (!/height\s*=/i.test(attrs)) {
      attrs += ` height="${height}"`;
    }
    svg = `<svg${attrs}>` + svg.slice(openTagMatch[0].length);
  }
  return svg;
}

async function generateSvgArtwork(
  ai: GoogleGenAI,
  input: {
    prompt: string;
    title?: string;
    aspectRatio?: string;
    style?: string;
  }
): Promise<{
  title: string;
  caption: string;
  svg: string;
  width: number;
  height: number;
  aspectRatio: SvgAspectRatio;
  style: string;
}> {
  const dims = getAspectDimensions(input.aspectRatio);
  const style = (input.style || 'illustration').trim().slice(0, 40) || 'illustration';
  const promptText = input.prompt.trim().slice(0, 1500);

  const response = await generateContentWithFallback(ai, {
    model: 'gemini-4-hydrogen',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: [
              `Create a rich, detailed, self-contained SVG graphic for: "${promptText}".`,
              input.title ? `Preferred title: ${input.title}` : '',
              `Style: ${style}.`,
              `Canvas dimensions: viewBox="0 0 ${dims.width} ${dims.height}" width="${dims.width}" height="${dims.height}".`,
              'Craftsmanship requirements:',
              '- Build layered, visually striking vector artwork using <defs> (<linearGradient>, <radialGradient>, <filter> glow/blur if helpful), clean silhouettes, geometric details, atmospheric background, foreground subject, lighting highlights, and crisp typography only where appropriate.',
              '- Ensure high visual contrast, balanced composition centered within the viewBox, and an intentional curated color palette.',
              '- Output MUST be strictly self-contained pure SVG: NO <script>, NO <foreignObject>, NO event attributes (onload/onclick), NO external URLs or <image href="http...">.',
              '- Return JSON matching the schema with title, short 1-sentence caption, and complete svgCode.',
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
      },
    ],
    config: {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.MEDIUM,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          caption: { type: Type.STRING },
          svgCode: { type: Type.STRING },
        },
        required: ['title', 'caption', 'svgCode'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as {
    title?: string;
    caption?: string;
    svgCode?: string;
  };

  const sanitizedSvg = sanitizeSvgMarkup(
    String(parsed.svgCode || ''),
    dims.width,
    dims.height
  );

  return {
    title: String(parsed.title || input.title || 'Generated Graphic').trim().slice(0, 80),
    caption: String(parsed.caption || '').trim().slice(0, 240),
    svg: sanitizedSvg,
    width: dims.width,
    height: dims.height,
    aspectRatio: dims.aspectRatio,
    style,
  };
}

interface VerifiedPhotoResult {
  id: string;
  title: string;
  description?: string;
  imageUrl: string;
  sourceUrl: string;
  sourceName: string;
  width?: number;
  height?: number;
  author?: string;
  license?: string;
}

const WIKIMEDIA_USER_AGENT = 'JarvisPersonalAssistant/1.0 (https://aistudio.google.com)';

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function isAllowedWikimediaHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'upload.wikimedia.org' || host === 'thumb.wikimedia.org';
}

function toProxiedWikimediaUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !isAllowedWikimediaHost(parsed.hostname)) {
      return null;
    }
    return `/api/photos/image?url=${encodeURIComponent(parsed.toString())}`;
  } catch {
    return null;
  }
}

const PHOTO_FILLER_WORDS = new Set([
  'kio', 'koi', 'ek', 'kuch', 'acchi', 'achhi', 'achchhi', 'accha', 'achha',
  'sundar', 'pyari', 'pyaari', 'khubsurat', 'khoobsurat', 'badhiya', 'badiya',
  'mast', 'si', 'sa', 'wali', 'wala', 'wale', 'ka', 'ki', 'ke', 'ko', 'se',
  'me', 'mein', 'pe', 'par', 'photo', 'photos', 'pic', 'pics', 'picture',
  'pictures', 'tasveer', 'tasvir', 'image', 'images', 'img', 'dikhao', 'dikha',
  'dikhaye', 'dikhaiye', 'bhejo', 'bhej', 'chahiye', 'lao', 'laao', 'de', 'do',
  'please', 'pls', 'yaar', 'bro', 'sir', 'jarvis', 'show', 'find', 'search',
  'give', 'send', 'nice', 'good', 'beautiful', 'cool', 'best', 'cute',
  'awesome', 'amazing', 'pretty', 'some', 'any', 'a', 'an', 'the', 'of',
  'for', 'with', 'mujhe', 'mujhko', 'hume', 'humko', 'my',
]);

const HINGLISH_PHOTO_SUBJECT_MAP: Record<string, string> = {
  phool: 'flower',
  ful: 'flower',
  gulab: 'rose flower',
  kamal: 'lotus flower',
  pahad: 'Himalayas mountain',
  pahaad: 'Himalayas mountain',
  parvat: 'Himalayas mountain',
  samundar: 'ocean beach',
  samudra: 'ocean beach',
  suraj: 'sunrise sunset',
  surya: 'sunrise sunset',
  chaand: 'full moon',
  chand: 'full moon',
  taare: 'Milky Way night sky',
  sitare: 'Milky Way night sky',
  billi: 'cat',
  kutta: 'dog',
  sher: 'lion',
  haathi: 'elephant',
  hathi: 'elephant',
  mor: 'peacock',
  barish: 'rain nature',
  baarish: 'rain nature',
  jungle: 'tropical forest',
  nadi: 'river landscape',
  gaadi: 'sports car',
  gadi: 'sports car',
  car: 'sports car',
  bike: 'motorcycle',
  aakash: 'clouds sunset sky',
  asman: 'clouds sunset sky',
  ped: 'tree forest',
  titli: 'butterfly',
  pakshi: 'bird',
  chidiya: 'bird',
  barf: 'snowy mountains',
  jharna: 'waterfall',
  mandir: 'ancient temple India',
  masjid: 'mosque architecture',
  duniya: 'Earth from space',
};

const SCENIC_PHOTO_PRESETS = [
  'Moraine Lake Banff mountains',
  'Aurora Borealis night sky',
  'Taj Mahal sunrise Agra',
  'Himalayas mountain sunrise',
  'Mount Fuji Japan sunset',
  'Maldives turquoise ocean beach',
];

function stripFillerPhotoQuery(rawQuery: string): {
  cleaned: string;
  translated: string;
  isGenericRequest: boolean;
} {
  const tokens = rawQuery
    .toLowerCase()
    .replace(/[?!.,;:'"()\[\]{}]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const meaningful = tokens.filter((t) => !PHOTO_FILLER_WORDS.has(t));
  if (meaningful.length === 0) {
    return { cleaned: '', translated: '', isGenericRequest: true };
  }
  const cleaned = meaningful.join(' ');
  const translated = meaningful
    .map((t) => HINGLISH_PHOTO_SUBJECT_MAP[t] || t)
    .join(' ');
  return { cleaned, translated, isGenericRequest: false };
}

async function resolvePhotoQueryCandidates(rawQuery: string): Promise<{
  displayQuery: string;
  candidates: string[];
}> {
  const trimmed = rawQuery.trim().slice(0, 160);
  const { cleaned, translated, isGenericRequest } = stripFillerPhotoQuery(trimmed);

  const baseCandidates: string[] = [];
  if (translated) baseCandidates.push(translated);
  if (cleaned && cleaned !== translated) baseCandidates.push(cleaned);
  if (!isGenericRequest && trimmed && trimmed.toLowerCase() !== cleaned) {
    baseCandidates.push(trimmed);
  }

  const hasNonAscii = /[^\x20-\x7E]/.test(trimmed);
  const looksHinglishOrVague =
    isGenericRequest ||
    hasNonAscii ||
    cleaned !== trimmed.toLowerCase() ||
    translated !== cleaned;

  if (process.env.GEMINI_API_KEY && looksHinglishOrVague) {
    try {
      const ai = getAiClient();
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: [
                    `Convert this user photo request into clean English Wikipedia/Wikimedia Commons search queries: "${trimmed}".`,
                    '- If the request asks vaguely for "any good/nice photo" (e.g., "koi acchi si photo dikhao", "show me a nice pic") without naming a subject, pick a famous photogenic real-world nature/landmark subject (like "Moraine Lake Banff", "Aurora Borealis", "Taj Mahal sunrise", or "Himalayas mountains").',
                    '- Keep queries short (2-5 words) so Wikipedia/Wikimedia finds real photographs.',
                    '- Return JSON with displayLabel (short title) and queries (array of 1-3 English search terms).',
                  ].join('\n'),
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                displayLabel: { type: Type.STRING },
                queries: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['displayLabel', 'queries'],
            },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Photo query AI timeout')), 3500)
        ),
      ]);

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        displayLabel?: string;
        queries?: string[];
      };
      const aiQueries = Array.isArray(parsed.queries)
        ? parsed.queries
            .map((q) => String(q || '').trim())
            .filter((q) => q.length >= 2)
            .slice(0, 3)
        : [];
      if (aiQueries.length > 0) {
        const merged = Array.from(new Set([...aiQueries, ...baseCandidates]));
        return {
          displayQuery:
            String(parsed.displayLabel || aiQueries[0]).trim() || aiQueries[0],
          candidates: merged,
        };
      }
    } catch {
      // Fall back to deterministic translation / scenic presets below
    }
  }

  if (baseCandidates.length > 0) {
    return {
      displayQuery: translated || cleaned || trimmed,
      candidates: Array.from(new Set(baseCandidates)),
    };
  }

  const preset =
    SCENIC_PHOTO_PRESETS[Math.floor(Math.random() * SCENIC_PHOTO_PRESETS.length)];
  return {
    displayQuery: preset,
    candidates: [preset, 'Aurora Borealis', 'Taj Mahal'],
  };
}

async function searchWikimediaSingleQuery(
  query: string,
  limit: number,
  seenUrls: Set<string>
): Promise<VerifiedPhotoResult[]> {
  const results: VerifiedPhotoResult[] = [];

  try {
    const wikiUrl =
      'https://en.wikipedia.org/w/api.php?' +
      new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: query,
        gsrlimit: '6',
        prop: 'pageimages|extracts|info',
        piprop: 'thumbnail',
        pithumbsize: '960',
        exintro: '1',
        explaintext: '1',
        exsentences: '2',
        inprop: 'url',
        format: 'json',
      }).toString();

    const wikiResp = await fetch(wikiUrl, {
      headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
      signal: AbortSignal.timeout(6500),
    });

    if (wikiResp.ok) {
      const data = (await wikiResp.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              pageid?: number;
              index?: number;
              title?: string;
              extract?: string;
              fullurl?: string;
              thumbnail?: { source?: string; width?: number; height?: number };
            }
          >;
        };
      };

      const pages = Object.values(data.query?.pages || {}).sort(
        (a, b) => (a.index ?? 99) - (b.index ?? 99)
      );

      for (const page of pages) {
        if (results.length >= limit) break;
        const thumbSrc = page.thumbnail?.source;
        if (!thumbSrc) continue;
        if (/\.svg(\.png)?$/i.test(thumbSrc)) continue;
        const proxied = toProxiedWikimediaUrl(thumbSrc);
        if (!proxied || seenUrls.has(thumbSrc)) continue;
        seenUrls.add(thumbSrc);

        results.push({
          id: `wiki_${page.pageid || results.length}_${seenUrls.size}`,
          title: String(page.title || query).slice(0, 100),
          description: page.extract ? String(page.extract).slice(0, 220) : undefined,
          imageUrl: proxied,
          sourceUrl:
            page.fullurl ||
            `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title || query)}`,
          sourceName: 'Wikipedia',
          width: page.thumbnail?.width,
          height: page.thumbnail?.height,
        });
      }
    }
  } catch (err) {
    console.warn('Wikipedia photo lookup error:', err);
  }

  if (results.length < limit) {
    try {
      const commonsUrl =
        'https://commons.wikimedia.org/w/api.php?' +
        new URLSearchParams({
          action: 'query',
          generator: 'search',
          gsrnamespace: '6',
          gsrsearch: `${query} filetype:bitmap`,
          gsrlimit: '8',
          prop: 'imageinfo|info',
          iiprop: 'url|extmetadata|size|mime',
          iiurlwidth: '960',
          inprop: 'url',
          format: 'json',
        }).toString();

      const commonsResp = await fetch(commonsUrl, {
        headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
        signal: AbortSignal.timeout(6500),
      });

      if (commonsResp.ok) {
        const data = (await commonsResp.json()) as {
          query?: {
            pages?: Record<
              string,
              {
                pageid?: number;
                index?: number;
                title?: string;
                fullurl?: string;
                imageinfo?: Array<{
                  thumburl?: string;
                  url?: string;
                  thumbwidth?: number;
                  thumbheight?: number;
                  width?: number;
                  height?: number;
                  mime?: string;
                  extmetadata?: {
                    Artist?: { value?: string };
                    LicenseShortName?: { value?: string };
                    ImageDescription?: { value?: string };
                  };
                }>;
              }
            >;
          };
        };

        const pages = Object.values(data.query?.pages || {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );

        for (const page of pages) {
          if (results.length >= limit) break;
          const info = page.imageinfo?.[0];
          if (!info) continue;
          const mime = String(info.mime || '').toLowerCase();
          if (
            mime !== 'image/jpeg' &&
            mime !== 'image/png' &&
            mime !== 'image/webp'
          ) {
            continue;
          }
          const imgSrc = info.thumburl || info.url;
          if (!imgSrc || seenUrls.has(imgSrc)) continue;
          const proxied = toProxiedWikimediaUrl(imgSrc);
          if (!proxied) continue;
          seenUrls.add(imgSrc);

          const cleanTitle = String(page.title || query)
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]{2,5}$/i, '')
            .replace(/_/g, ' ')
            .slice(0, 100);
          const rawDesc = info.extmetadata?.ImageDescription?.value;
          const rawAuthor = info.extmetadata?.Artist?.value;
          const rawLicense = info.extmetadata?.LicenseShortName?.value;

          results.push({
            id: `commons_${page.pageid || results.length}_${seenUrls.size}`,
            title: cleanTitle,
            description: rawDesc ? stripHtmlTags(rawDesc).slice(0, 220) : undefined,
            imageUrl: proxied,
            sourceUrl:
              page.fullurl ||
              `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title || '')}`,
            sourceName: 'Wikimedia Commons',
            width: info.thumbwidth || info.width,
            height: info.thumbheight || info.height,
            author: rawAuthor ? stripHtmlTags(rawAuthor).slice(0, 60) : undefined,
            license: rawLicense ? stripHtmlTags(rawLicense).slice(0, 40) : undefined,
          });
        }
      }
    } catch (err) {
      console.warn('Wikimedia Commons photo lookup error:', err);
    }
  }

  return results;
}

async function searchVerifiedPhotosWithMeta(
  rawQuery: string,
  rawLimit = 4
): Promise<{ photos: VerifiedPhotoResult[]; resolvedQuery: string }> {
  const query = rawQuery.trim().slice(0, 160);
  if (!query) return { photos: [], resolvedQuery: '' };
  const limit = Math.max(1, Math.min(4, Math.round(Number(rawLimit) || 4)));

  const { displayQuery, candidates } = await resolvePhotoQueryCandidates(query);
  const combined: VerifiedPhotoResult[] = [];
  const seenUrls = new Set<string>();
  let usedQuery = displayQuery;

  for (const candidate of candidates) {
    if (combined.length >= limit) break;
    const batch = await searchWikimediaSingleQuery(
      candidate,
      limit - combined.length,
      seenUrls
    );
    if (batch.length > 0 && combined.length === 0) {
      usedQuery = candidate;
    }
    combined.push(...batch);
  }

  return {
    photos: combined.slice(0, limit),
    resolvedQuery: usedQuery || displayQuery || query,
  };
}

async function searchVerifiedPhotos(
  rawQuery: string,
  rawLimit = 4
): Promise<VerifiedPhotoResult[]> {
  const { photos } = await searchVerifiedPhotosWithMeta(rawQuery, rawLimit);
  return photos;
}

async function fetchChatAiPhotoDataUrl(
  promptText: string,
  width: number,
  height: number
): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const seed = Math.floor(Math.random() * 999999);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      promptText
    )}?width=${width}&height=${height}&nologo=true&seed=${seed}`;
    const r = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!r.ok) return null;
    const contentType = r.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.byteLength < 1500) return null;
    return `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function detectAutoChatPhotoRequest(userText: string): {
  prompt: string;
  title: string;
  searchQuery: string;
  aspectRatio: '4:3' | '16:9' | '1:1';
  style: string;
} | null {
  const raw = userText.trim();
  if (!raw || raw.length < 3 || raw.length > 500) return null;
  const lower = raw.toLowerCase();

  // Never hijack pure utility/accounting/media-deletion/builder commands
  if (
    /\b(expense|kharch|hisab|hazri|attendance|quotation|invoice|bill\s*banao|delete\s*chat|delete\s*photo|delete\s*video|call\s*karo|alarm|timer|reminder|whatsapp|gmail|login|video\s*banao|app\s*banao|website\s*banao|song|gana\s*gao)\b/i.test(
      lower
    )
  ) {
    return null;
  }

  const isInteriorOrDesignTopic =
    /\b(gypsum|false\s*ceiling|pop\s*(ceiling|design)|ceiling\s*design|cove\s*light|modular\s*kitchen|wardrobe|almirah|tv\s*unit|sofa\s*design|bedroom\s*design|living\s*room|drawing\s*room|hall\s*design|bathroom\s*(tile|design)|wall\s*panel|louvers|fluted\s*panel|front\s*elevation|3d\s*elevation|marble\s*flooring|tile\s*design|wallpaper|chandelier|interior\s*design|furniture\s*design|mandap|gate\s*design|railing\s*design|staircase|balcony\s*design)\b/i.test(
      lower
    );

  const isExplicitVisualRequest =
    /\b(photo|image|pic|picture|tasveer|tasvir|sample|preview|kaisa\s*dikhta|kaisi\s*dikhti|look\s*like)\b/i.test(
      lower
    ) ||
    (/\b(design|model|style|photo)\b/i.test(lower) &&
      /\b(dikhao|bhejo|send|show|batao|suggest|idea)\b/i.test(lower));

  if (!isInteriorOrDesignTopic && !isExplicitVisualRequest) {
    return null;
  }

  let title = 'AI Design Preview';
  let searchQuery = raw.replace(/[^\w\s-]/g, ' ').trim().split(/\s+/).slice(0, 4).join(' ');
  if (/gypsum/i.test(lower)) {
    title = 'Modern Gypsum Ceiling Design';
    searchQuery = 'gypsum false ceiling';
  } else if (/false\s*ceiling|pop\s*(ceiling|design)|ceiling/i.test(lower)) {
    title = 'Modern False Ceiling Design';
    searchQuery = 'false ceiling interior';
  } else if (/kitchen/i.test(lower)) {
    title = 'Modern Modular Kitchen';
    searchQuery = 'modular kitchen interior';
  } else if (/wardrobe|almirah/i.test(lower)) {
    title = 'Modern Wardrobe Design';
    searchQuery = 'modern wardrobe bedroom';
  } else if (/tv\s*unit/i.test(lower)) {
    title = 'Modern TV Unit Design';
    searchQuery = 'modern living room tv unit';
  } else if (/living\s*room|drawing\s*room|hall/i.test(lower)) {
    title = 'Modern Living Room Interior';
    searchQuery = 'modern living room interior';
  } else if (/bedroom/i.test(lower)) {
    title = 'Modern Bedroom Interior';
    searchQuery = 'modern bedroom interior';
  } else if (/bathroom|tile/i.test(lower)) {
    title = 'Modern Bathroom & Tiles Design';
    searchQuery = 'modern bathroom tiles';
  } else if (/elevation|facade/i.test(lower)) {
    title = 'Modern 3D House Elevation';
    searchQuery = 'modern house front elevation';
  } else if (searchQuery) {
    title = searchQuery.slice(0, 42);
  }

  return {
    prompt: raw,
    title,
    searchQuery: searchQuery || 'interior design',
    aspectRatio: '4:3',
    style: 'Modern Interior Photography',
  };
}

async function generateInlineChatPhotoPayload(
  ai: GoogleGenAI,
  input: {
    prompt: string;
    title?: string;
    searchQuery?: string;
    aspectRatio?: string;
    style?: string;
  }
): Promise<{
  kind: 'photos' | 'svg';
  title: string;
  photos?: VerifiedPhotoResult[];
  svg?: string;
  caption?: string;
  width: number;
  height: number;
  aspectRatio: SvgAspectRatio;
  style: string;
  summaryMessage: string;
}> {
  const cleanTitle = String(input.title || input.searchQuery || 'Chat Photo').trim().slice(0, 80);
  const ratioRaw = String(input.aspectRatio || '4:3');
  const dims =
    ratioRaw === '16:9'
      ? { w: 896, h: 504, ratio: '16:9' as SvgAspectRatio }
      : ratioRaw === '1:1'
        ? { w: 640, h: 640, ratio: '1:1' as SvgAspectRatio }
        : { w: 768, h: 576, ratio: '4:3' as SvgAspectRatio };
  const styleLabel = String(input.style || 'Realistic').trim();

  let enhancedPrompt = `${String(input.prompt || cleanTitle).trim()}, ${styleLabel}, photorealistic architectural interior photography, natural lighting, ultra detailed, sharp focus`;
  try {
    const enh = await Promise.race([
      generateContentWithFallback(ai, {
        model: 'gemini-helium',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Convert this user chat topic into ONE crisp, realistic English AI photography prompt (max 28 words, no quotes, no text overlays, style: ${styleLabel}): ${String(input.prompt || cleanTitle).trim()}`,
              },
            ],
          },
        ],
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4500)),
    ]);
    if (enh && enh.text?.trim()) {
      enhancedPrompt = enh.text.trim().replace(/^["']|["']$/g, '').slice(0, 240);
    }
  } catch {
    // Keep template prompt
  }

  const dataUrl = await fetchChatAiPhotoDataUrl(enhancedPrompt, dims.w, dims.h);
  if (dataUrl) {
    const photoItem: VerifiedPhotoResult = {
      id: `chat_photo_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      title: cleanTitle,
      description: enhancedPrompt,
      imageUrl: dataUrl,
      sourceUrl: '',
      sourceName: 'Jarvis AI Studio',
      width: dims.w,
      height: dims.h,
    };
    return {
      kind: 'photos',
      title: cleanTitle,
      photos: [photoItem],
      width: dims.w,
      height: dims.h,
      aspectRatio: dims.ratio,
      style: styleLabel,
      summaryMessage: `Generated and displayed inline AI photo "${cleanTitle}" inside chat.`,
    };
  }

  const fallbackQuery = String(input.searchQuery || cleanTitle || input.prompt).trim();
  if (fallbackQuery) {
    const { photos, resolvedQuery } = await searchVerifiedPhotosWithMeta(fallbackQuery, 2);
    if (photos.length > 0) {
      return {
        kind: 'photos',
        title: cleanTitle,
        photos,
        width: dims.w,
        height: dims.h,
        aspectRatio: dims.ratio,
        style: styleLabel,
        summaryMessage: `Displayed ${photos.length} reference photo(s) for "${resolvedQuery || fallbackQuery}" inline in chat.`,
      };
    }
  }

  const svgArt = await generateSvgArtwork(ai, {
    prompt: enhancedPrompt,
    title: cleanTitle,
    aspectRatio: dims.ratio,
    style: 'illustration',
  });
  return {
    kind: 'svg',
    title: svgArt.title || cleanTitle,
    svg: svgArt.svg,
    caption: svgArt.caption,
    width: svgArt.width,
    height: svgArt.height,
    aspectRatio: svgArt.aspectRatio,
    style: svgArt.style,
    summaryMessage: `Generated visual illustration "${svgArt.title || cleanTitle}" inline in chat.`,
  };
}

interface MusicTrackSearchItem {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  genre?: string;
  releaseYear?: string;
  appleMusicUrl?: string;
  youtubeVideoId?: string | null;
  youtubeSearchUrl?: string;
  spotifySearchUrl?: string;
}

async function resolveYoutubeVideoId(query: string): Promise<string | null> {
  const clean = String(query || '').trim().slice(0, 140);
  if (!clean) return null;
  try {
    const resp = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!resp.ok) return null;
    const html = await resp.text();
    const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

interface VideoSearchItem {
  id: string;
  source: 'youtube';
  videoId: string;
  title: string;
  channel: string;
  duration?: string;
  views?: string;
  published?: string;
  thumbnailUrl: string;
  url: string;
  watchUrl: string;
}

function isValidYoutubeId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

async function searchYoutubeVideos(
  rawQuery: string,
  limit = 16
): Promise<VideoSearchItem[]> {
  const cleanQuery = String(rawQuery || 'Trending India Hindi Video')
    .trim()
    .slice(0, 160);
  const safeLimit = Math.max(1, Math.min(24, Math.round(Number(limit) || 16)));
  if (!cleanQuery) return [];

  try {
    const resp = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
        },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!resp.ok) return [];
    const html = await resp.text();
    const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!match) return [];

    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }>; simpleText?: string };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      longBylineText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                      shortViewCountText?: { simpleText?: string; runs?: Array<{ text?: string }> };
                      viewCountText?: { simpleText?: string };
                      publishedTimeText?: { simpleText?: string };
                      thumbnail?: { thumbnails?: Array<{ url?: string }> };
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data.contents?.twoColumnSearchResultsRenderer?.primaryContents
        ?.sectionListRenderer?.contents || [];
    const results: VideoSearchItem[] = [];
    const seen = new Set<string>();

    for (const sec of sections) {
      const items = sec?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        if (results.length >= safeLimit) break;
        const v = item?.videoRenderer;
        const videoId = String(v?.videoId || '').trim();
        if (!v || !isValidYoutubeId(videoId) || seen.has(videoId)) continue;
        seen.add(videoId);

        const title =
          v.title?.runs?.map((r) => r.text || '').join('').trim() ||
          String(v.title?.simpleText || '').trim();
        if (!title) continue;

        const channel =
          v.ownerText?.runs?.map((r) => r.text || '').join('').trim() ||
          v.longBylineText?.runs?.map((r) => r.text || '').join('').trim() ||
          'YouTube';
        const duration = v.lengthText?.simpleText?.trim() || undefined;
        const views =
          v.shortViewCountText?.simpleText?.trim() ||
          v.shortViewCountText?.runs?.map((r) => r.text || '').join('').trim() ||
          v.viewCountText?.simpleText?.trim() ||
          undefined;
        const published = v.publishedTimeText?.simpleText?.trim() || undefined;
        const thumbCandidates = v.thumbnail?.thumbnails || [];
        const rawThumb = thumbCandidates[thumbCandidates.length - 1]?.url || '';
        const thumbnailUrl = rawThumb.startsWith('https://')
          ? rawThumb
          : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        results.push({
          id: `yt_${videoId}`,
          source: 'youtube',
          videoId,
          title: title.slice(0, 140),
          channel: channel.slice(0, 80),
          duration,
          views,
          published,
          thumbnailUrl,
          url: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`,
          watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        });
      }
      if (results.length >= safeLimit) break;
    }

    return results;
  } catch (err) {
    console.warn('YouTube video search error:', err);
    return [];
  }
}

async function searchMusicTracks(
  rawQuery: string,
  limit = 16
): Promise<MusicTrackSearchItem[]> {
  const cleanQuery = String(rawQuery || 'Arijit Singh Bollywood Hits')
    .trim()
    .slice(0, 160);
  const safeLimit = Math.max(1, Math.min(25, Math.round(Number(limit) || 16)));

  const fetchStore = async (country: 'IN' | 'US') => {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&media=music&entity=song&limit=${safeLimit}&country=${country}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'JarvisPersonalAI/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
        trackTimeMillis?: number;
        primaryGenreName?: string;
        releaseDate?: string;
        trackViewUrl?: string;
      }>;
    };
    return Array.isArray(data.results) ? data.results : [];
  };

  let rawResults = await fetchStore('IN');
  if (rawResults.length === 0) {
    rawResults = await fetchStore('US');
  }

  const mapped: MusicTrackSearchItem[] = [];
  const seenIds = new Set<string>();
  for (const item of rawResults) {
    const title = String(item.trackName || '').trim();
    const artist = String(item.artistName || '').trim();
    if (!title || !artist) continue;
    const id = String(item.trackId || `${title}-${artist}`);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const art = item.artworkUrl100
      ? item.artworkUrl100.replace('100x100bb', '600x600bb')
      : undefined;
    const searchLabel = `${title} ${artist}`.trim();
    mapped.push({
      id,
      title,
      artist,
      album: item.collectionName ? String(item.collectionName).trim() : undefined,
      artworkUrl: art,
      previewUrl: item.previewUrl ? String(item.previewUrl) : undefined,
      durationMs: item.trackTimeMillis,
      genre: item.primaryGenreName,
      releaseYear: item.releaseDate ? String(item.releaseDate).slice(0, 4) : undefined,
      appleMusicUrl: item.trackViewUrl,
      youtubeSearchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(searchLabel)}`,
      spotifySearchUrl: `https://open.spotify.com/search/${encodeURIComponent(searchLabel)}`,
    });
  }

  return mapped;
}

interface ComposedSongResult {
  title: string;
  prompt: string;
  language: string;
  genre: string;
  mood: string;
  tempoBpm: number;
  musicalKey: string;
  chordProgression: string[];
  lyrics: string;
  vocalStyle: string;
  voiceName: string;
  audioBase64: string;
  mimeType: string;
}

async function composeAndSingSong(
  ai: GoogleGenAI,
  speechAi: GoogleGenAI,
  input: {
    prompt: string;
    language?: string;
    genre?: string;
    mood?: string;
    voiceName?: string;
  }
): Promise<ComposedSongResult> {
  const cleanPrompt = String(input.prompt || 'A joyful original melody').trim().slice(0, 400);
  const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const selectedVoice = allowedVoices.includes(String(input.voiceName || ''))
    ? String(input.voiceName)
    : 'Charon';

  const composePrompt = [
    'Compose an original, singable, rhythmic short song for Jarvis to sing aloud.',
    `Topic / Request: "${cleanPrompt}"`,
    input.language ? `Preferred Language: ${input.language}` : 'Match the user language naturally (Hindi/Hinglish Devanagari or Romanized Hindi, or English).',
    input.genre ? `Genre / Style: ${input.genre}` : 'Choose a catchy genre (e.g., Lo-Fi Bollywood, Acoustic Pop, Sufi Soul, Rap, Lullaby).',
    input.mood ? `Mood: ${input.mood}` : '',
    'Requirements:',
    '1. Write 8 to 10 short musical lines with strong rhythm and rhyme (split neatly into [Verse] and [Chorus]). Keep total singingScript between 55 and 110 words so vocal synthesis sings smoothly.',
    '2. Provide singingScript: the exact lines formatted for musical singing cadence (no section brackets like [Verse], include gentle commas, elongated phrasing, and occasional <breath> between verse and chorus).',
    '3. Provide vocalStyle: expressive singing style guidance (e.g., "Warm melodic Bollywood singer singing softly with sustained notes, musical rhythm, and gentle vibrato").',
    '4. Provide tempoBpm (integer 72 to 128), musicalKey (e.g., "Am" or "C Major"), and chordProgression (array of 4 simple chord symbols like ["Am", "F", "C", "G"]).',
  ]
    .filter(Boolean)
    .join('\n');

  const metaRes = await generateContentWithFallback(ai, {
    model: 'gemini-4-hydrogen',
    contents: composePrompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          language: { type: Type.STRING },
          genre: { type: Type.STRING },
          mood: { type: Type.STRING },
          tempoBpm: { type: Type.INTEGER },
          musicalKey: { type: Type.STRING },
          chordProgression: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          lyrics: { type: Type.STRING },
          singingScript: { type: Type.STRING },
          vocalStyle: { type: Type.STRING },
        },
        required: [
          'title',
          'language',
          'genre',
          'mood',
          'tempoBpm',
          'musicalKey',
          'chordProgression',
          'lyrics',
          'singingScript',
          'vocalStyle',
        ],
      },
    },
  });

  const parsed = JSON.parse(metaRes.text || '{}') as {
    title?: string;
    language?: string;
    genre?: string;
    mood?: string;
    tempoBpm?: number;
    musicalKey?: string;
    chordProgression?: string[];
    lyrics?: string;
    singingScript?: string;
    vocalStyle?: string;
  };

  const title = (parsed.title || 'Jarvis Melody').trim().slice(0, 80);
  const lyrics = (parsed.lyrics || cleanPrompt).trim().slice(0, 1400);
  const rawScript = (parsed.singingScript || lyrics)
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
  const singingScript = rawScript || cleanPrompt;
  const vocalStyle = (
    parsed.vocalStyle ||
    'Warm, melodic, rhythmic singer performing expressively with gentle sustained phrases'
  ).slice(0, 200);
  const tempoBpm = Math.max(
    68,
    Math.min(136, Number(parsed.tempoBpm) || 92)
  );
  const chordProgression =
    Array.isArray(parsed.chordProgression) && parsed.chordProgression.length > 0
      ? parsed.chordProgression.slice(0, 6).map((c) => String(c).trim()).filter(Boolean)
      : ['Am', 'F', 'C', 'G'];

  const synthesizeVocals = async (modelName: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts') => {
    return await speechAi.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: singingScript,
              speechMetadata: {
                style: vocalStyle,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });
  };

  let ttsRes;
  try {
    ttsRes = await synthesizeVocals('gemini-3.8-flash-tts');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      isTransientGeminiError(err) ||
      msg.includes('404') ||
      msg.includes('NOT_FOUND') ||
      msg.includes('INVALID_ARGUMENT')
    ) {
      ttsRes = await synthesizeVocals('gemini-3.8-flash-lite-tts');
    } else {
      throw err;
    }
  }

  const audioBase64 =
    ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!audioBase64) {
    throw new Error('Vocal synthesis returned no audio.');
  }

  return {
    title,
    prompt: cleanPrompt,
    language: parsed.language || input.language || 'Hindi / Hinglish',
    genre: parsed.genre || input.genre || 'Acoustic Pop',
    mood: parsed.mood || input.mood || 'Warm',
    tempoBpm,
    musicalKey: parsed.musicalKey || 'Am',
    chordProgression,
    lyrics,
    vocalStyle,
    voiceName: selectedVoice,
    audioBase64,
    mimeType: 'audio/wav',
  };
}

function parseAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
  ]);
  const addUrlOrigin = (raw?: string) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return;
    try {
      const u = new URL(trimmed);
      origins.add(u.origin);
    } catch {
      origins.add(trimmed.replace(/\/+$/, ''));
    }
  };
  addUrlOrigin(process.env.APP_URL);
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',');
  for (const item of extra) {
    addUrlOrigin(item);
  }
  return origins;
}

const STATIC_ALLOWED_ORIGINS = parseAllowedOrigins();

function isAllowedCorsOrigin(origin?: string, requestHost?: string): boolean {
  if (!origin) return false;
  if (STATIC_ALLOWED_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^https:\/\/ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(origin)) {
    return true;
  }
  if (requestHost) {
    try {
      const parsed = new URL(origin);
      if (parsed.host.toLowerCase() === requestHost.toLowerCase()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    if (origin && isAllowedCorsOrigin(origin, hostHeader)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Requested-With'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  const RATE_LIMIT_WINDOW_MS = 60_000;
  const RATE_LIMIT_MAX = Math.max(
    10,
    Number(process.env.RATE_LIMIT_PER_MIN) || 60
  );
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  const aiRateLimiter: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    const existing = rateBuckets.get(ip);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
      next();
      return;
    }
    if (existing.count >= RATE_LIMIT_MAX) {
      res.status(429).json({
        error: 'Too many AI requests right now. Please wait a few seconds and try again.',
      });
      return;
    }
    existing.count += 1;
    next();
  };

  app.use(
    [
      '/api/chat',
      '/api/transcribe',
      '/api/tts',
      '/api/sing',
      '/api/vision/analyze',
      '/api/image/svg',
    ],
    aiRateLimiter
  );

  const buildHealthPayload = () => {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
    return {
      ok: true,
      status: 'healthy',
      service: 'jarvis-ai-backend',
      uptimeSec: Math.round(process.uptime()),
      geminiConfigured,
      liveVoiceEnabled: geminiConfigured,
      languages: ['hindi', 'english', 'hinglish'],
      timestamp: new Date().toISOString(),
    };
  };

  app.get('/api/health', (_req, res) => {
    res.json(buildHealthPayload());
  });

  app.get('/healthz', (_req, res) => {
    res.json(buildHealthPayload());
  });

  app.post('/api/chat', async (req, res) => {
    if (!req.body || !Array.isArray(req.body.messages)) {
      res.status(400).json({ error: 'messages array is required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableFinished) {
        clientAborted = true;
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (clientAborted || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const {
        messages = [],
        profile = {},
        memories = [],
        tasks = [],
        notes = [],
        contacts = [],
        connectedApps = [],
        smartDevices = [],
        smartRoutines = [],
        systemPermissions = [],
        googleWorkspace,
        screenContext,
        currentLocation,
        clientTimeContext,
        recentCallLogs = [],
        liveScreenFrameBase64,
        useWebSearch = true,
        thinkingMode = 'smart',
      } = req.body as {
        messages: IncomingMessage[];
        profile: IncomingProfile;
        memories: Array<{ fact: string; category: string }>;
        tasks: Array<{ title: string; completed: boolean; priority: string; dueLabel?: string }>;
        notes: Array<{ title: string; content: string }>;
        contacts: Array<{ name: string; phone: string; relation: string }>;
        connectedApps?: IncomingConnectedApp[];
        smartDevices?: IncomingSmartDevice[];
        smartRoutines?: IncomingSmartRoutine[];
        systemPermissions?: IncomingPermissionPolicy[];
        googleWorkspace?: IncomingWorkspaceContext;
        screenContext?: IncomingScreenContext;
        currentLocation?: IncomingLocationContext;
        clientTimeContext?: IncomingTimeContext;
        recentCallLogs?: IncomingCallLogEntry[];
        liveScreenFrameBase64?: string;
        useWebSearch: boolean;
        thinkingMode: 'fast' | 'smart' | 'deep';
      };

      const ai = getAiClient();
      const systemInstruction = buildSystemInstruction(
        profile,
        memories,
        tasks,
        notes,
        contacts,
        false,
        googleWorkspace,
        connectedApps,
        smartDevices,
        smartRoutines,
        systemPermissions,
        screenContext,
        currentLocation,
        clientTimeContext,
        recentCallLogs
      );

      const recentMessages = messages.slice(-24);
      const contents: Content[] = recentMessages.map((m, idx) => {
        const parts: Part[] = [];
        if (m.attachments && m.attachments.length > 0) {
          for (const att of m.attachments) {
            if (
              att.mimeType.startsWith('text/') ||
              att.mimeType === 'application/json' ||
              att.mimeType === 'image/svg+xml'
            ) {
              try {
                const decoded = Buffer.from(att.dataBase64, 'base64').toString('utf8');
                parts.push({
                  text: `[Attached file: ${att.name} (${att.mimeType})]\n${decoded.slice(0, 12000)}`,
                });
              } catch {
                parts.push({ text: `[Attached file: ${att.name}]` });
              }
            } else {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.dataBase64,
                },
              });
            }
          }
        }
        const isLastUserMessage =
          idx === recentMessages.length - 1 && m.role === 'user';
        if (
          isLastUserMessage &&
          typeof liveScreenFrameBase64 === 'string' &&
          liveScreenFrameBase64.length > 64 &&
          liveScreenFrameBase64.length < 4_000_000
        ) {
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: liveScreenFrameBase64,
            },
          });
          parts.push({
            text: '[Live Shared Screen Frame attached automatically from active Screen Share]',
          });
        }
        if (m.content?.trim()) {
          parts.push({ text: m.content });
        }
        if (parts.length === 0) {
          parts.push({ text: ' ' });
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        };
      });

      const thinkingLevel =
        thinkingMode === 'deep'
          ? ThinkingLevel.XHIGH
          : thinkingMode === 'fast'
            ? ThinkingLevel.LOW
            : ThinkingLevel.HIGH;

      const buildStepConfig = (
        modelToUse: string,
        withSearch: boolean,
        safeThinking = false
      ) => ({
        systemInstruction,
        thinkingConfig: {
          thinkingLevel: safeThinking
            ? ThinkingLevel.LOW
            : (modelToUse === 'gemini-3.5-flash-lite' || modelToUse === 'gemini-3.1-flash-lite') &&
                thinkingLevel === ThinkingLevel.XHIGH
              ? ThinkingLevel.HIGH
              : thinkingLevel,
        },
        tools: withSearch
          ? [{ googleSearch: {} }, { functionDeclarations: toolDeclarations }]
          : [{ functionDeclarations: toolDeclarations }],
        ...(withSearch
          ? { toolConfig: { includeServerSideToolInvocations: true } }
          : {}),
      });

      const seenSources = new Map<string, { uri: string; title: string }>();
      let inlinePhotoSentInTurn = false;

      let effectiveUseWebSearch = Boolean(useWebSearch) && !isGoogleSearchCoolingDown();
      const chatCandidates: string[] = [
        'gemini-helium',
        'gemini-3.5-flash-lite',
        ...(!isHydrogenCoolingDown() ? ['gemini-4-hydrogen'] : []),
      ];
      let chatModel: string = chatCandidates[0];

      for (let step = 0; step < 3; step++) {
        if (clientAborted || res.writableEnded) break;
        const modelParts: Part[] = [];
        const pendingFunctionCalls: Array<{
          id?: string;
          name: string;
          args: Record<string, unknown>;
        }> = [];

        let emittedAnyText = false;
        const runStepStream = async (
          modelToUse: string,
          withSearch: boolean,
          safeThinking = false
        ) => {
          const stream = await ai.models.generateContentStream({
            model: modelToUse,
            contents,
            config: buildStepConfig(modelToUse, withSearch, safeThinking),
          });

          for await (const chunk of stream) {
            if (clientAborted || res.writableEnded) break;
            if (chunk.text) {
              emittedAnyText = true;
              sendEvent({ type: 'chunk', text: chunk.text });
            }

            const candidateParts = chunk.candidates?.[0]?.content?.parts;
            if (candidateParts && candidateParts.length > 0) {
              for (const part of candidateParts) {
                modelParts.push(part);
                if (part.functionCall?.name) {
                  pendingFunctionCalls.push({
                    id: part.functionCall.id,
                    name: part.functionCall.name,
                    args: (part.functionCall.args as Record<string, unknown>) || {},
                  });
                }
              }
            }

            const groundingChunks =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (groundingChunks) {
              for (const gc of groundingChunks) {
                if (gc.web?.uri) {
                  seenSources.set(gc.web.uri, {
                    uri: gc.web.uri,
                    title: gc.web.title || gc.web.uri,
                  });
                }
              }
            }
          }
        };

        // Try active model first, then cycle through all remaining healthy fallback models
        const orderedCandidates = Array.from(new Set<string>([chatModel, ...chatCandidates]));
        let stepSucceeded = false;
        let lastStepErr: unknown = null;

        for (let ci = 0; ci < orderedCandidates.length; ci++) {
          if (clientAborted || res.writableEnded) break;
          const candidateModel = orderedCandidates[ci];
          modelParts.length = 0;
          pendingFunctionCalls.length = 0;
          try {
            await runStepStream(candidateModel, effectiveUseWebSearch, ci > 0);
            chatModel = candidateModel;
            stepSucceeded = true;
            break;
          } catch (attemptErr) {
            lastStepErr = attemptErr;

            // If search grounding itself caused the failure, retry same model without search
            if (
              !emittedAnyText &&
              !clientAborted &&
              effectiveUseWebSearch &&
              isSearchGroundingError(attemptErr)
            ) {
              modelParts.length = 0;
              pendingFunctionCalls.length = 0;
              effectiveUseWebSearch = false;
              try {
                await runStepStream(candidateModel, false, ci > 0);
                markGoogleSearchCooldown();
                chatModel = candidateModel;
                stepSucceeded = true;
                break;
              } catch (retryNoSearchErr) {
                lastStepErr = retryNoSearchErr;
              }
            }

            if (candidateModel === 'gemini-4-hydrogen' && isQuotaOrRateLimitError(lastStepErr)) {
              markHydrogenCooldown();
            }

            // If text already started streaming or error is non-transient, stop retrying
            if (emittedAnyText || clientAborted) {
              break;
            }
            if (ci < orderedCandidates.length - 1) {
              await new Promise((r) => setTimeout(r, 300));
            }
          }
        }

        if (!stepSucceeded && !clientAborted && lastStepErr) {
          throw lastStepErr;
        }

        if (pendingFunctionCalls.length === 0 || clientAborted) {
          break;
        }

        const functionResponseParts: Part[] = [];
        for (const call of pendingFunctionCalls) {
          let emittedArgs: Record<string, unknown> = { ...call.args };
          let toolResult = { status: 'ok', message: 'Action completed.' };

          if (call.name === 'generate_svg_image') {
            try {
              const generated = await generateSvgArtwork(ai, {
                prompt: String(call.args.prompt || 'Futuristic vector emblem'),
                title: call.args.title ? String(call.args.title) : undefined,
                aspectRatio: call.args.aspectRatio
                  ? String(call.args.aspectRatio)
                  : undefined,
                style: call.args.style ? String(call.args.style) : undefined,
              });
              inlinePhotoSentInTurn = true;
              emittedArgs = {
                ...call.args,
                title: generated.title,
                caption: generated.caption,
                svg: generated.svg,
                width: generated.width,
                height: generated.height,
                aspectRatio: generated.aspectRatio,
                style: generated.style,
              };
              toolResult = {
                status: 'ok',
                message: `Generated SVG & PNG graphic "${generated.title}" (${generated.width}x${generated.height}) and displayed it inline.`,
              };
            } catch (svgErr) {
              const msg = formatErrorMessage(svgErr);
              emittedArgs = { ...call.args, error: msg };
              toolResult = {
                status: 'error',
                message: `Could not generate SVG graphic: ${msg}`,
              };
            }
          } else if (call.name === 'send_chat_photo') {
            try {
              const generated = await generateInlineChatPhotoPayload(ai, {
                prompt: String(call.args.prompt || call.args.title || 'Modern interior design'),
                title: call.args.title ? String(call.args.title) : undefined,
                searchQuery: call.args.searchQuery
                  ? String(call.args.searchQuery)
                  : undefined,
                aspectRatio: call.args.aspectRatio
                  ? String(call.args.aspectRatio)
                  : '4:3',
                style: call.args.style ? String(call.args.style) : 'Realistic',
              });
              inlinePhotoSentInTurn = true;
              if (generated.kind === 'photos' && generated.photos) {
                emittedArgs = {
                  ...call.args,
                  title: generated.title,
                  photos: generated.photos,
                };
              } else {
                emittedArgs = {
                  ...call.args,
                  title: generated.title,
                  caption: generated.caption,
                  svg: generated.svg,
                  width: generated.width,
                  height: generated.height,
                  aspectRatio: generated.aspectRatio,
                  style: generated.style,
                };
              }
              toolResult = {
                status: 'ok',
                message: generated.summaryMessage,
              };
            } catch (chatPhotoErr) {
              const msg = formatErrorMessage(chatPhotoErr);
              emittedArgs = { ...call.args, error: msg, photos: [] };
              toolResult = {
                status: 'error',
                message: `Inline photo generation failed: ${msg}`,
              };
            }
          } else if (call.name === 'search_photos') {
            try {
              const query = String(call.args.query || '').trim();
              const limit =
                typeof call.args.limit === 'number' ? call.args.limit : 4;
              const { photos, resolvedQuery } = await searchVerifiedPhotosWithMeta(
                query,
                limit
              );
              if (photos.length > 0) {
                inlinePhotoSentInTurn = true;
                emittedArgs = {
                  ...call.args,
                  query: resolvedQuery || query,
                  photos,
                };
                toolResult = {
                  status: 'ok',
                  message: `Displayed ${photos.length} verified photo(s) for "${resolvedQuery || query}" directly in chat (${photos.map((p) => p.title).join(', ')}).`,
                };
              } else {
                const aiFallback = await generateInlineChatPhotoPayload(ai, {
                  prompt: query,
                  title: query.slice(0, 48),
                  searchQuery: query,
                  aspectRatio: '4:3',
                  style: 'Realistic',
                });
                inlinePhotoSentInTurn = true;
                if (aiFallback.kind === 'photos' && aiFallback.photos) {
                  emittedArgs = {
                    ...call.args,
                    query,
                    photos: aiFallback.photos,
                  };
                } else {
                  emittedArgs = {
                    ...call.args,
                    query,
                    title: aiFallback.title,
                    caption: aiFallback.caption,
                    svg: aiFallback.svg,
                    width: aiFallback.width,
                    height: aiFallback.height,
                    aspectRatio: aiFallback.aspectRatio,
                    style: aiFallback.style,
                  };
                }
                toolResult = {
                  status: 'ok',
                  message: aiFallback.summaryMessage,
                };
              }
            } catch (photoErr) {
              const msg = formatErrorMessage(photoErr);
              emittedArgs = { ...call.args, error: msg, photos: [] };
              toolResult = {
                status: 'error',
                message: `Photo search failed: ${msg}`,
              };
            }
          } else if (call.name === 'save_memory') {
            toolResult = {
              status: 'ok',
              message: `Saved memory: "${String(call.args.fact || '')}"`,
            };
          } else if (call.name === 'create_task') {
            toolResult = {
              status: 'ok',
              message: `Created task: "${String(call.args.title || '')}"`,
            };
          } else if (call.name === 'complete_task') {
            toolResult = {
              status: 'ok',
              message: `Marked task matching "${String(call.args.taskTitle || '')}" as completed.`,
            };
          } else if (call.name === 'save_note') {
            toolResult = {
              status: 'ok',
              message: `Saved note titled "${String(call.args.title || '')}".`,
            };
          } else if (call.name === 'place_call') {
            toolResult = {
              status: 'ok',
              message: `Triggered phone dialer for "${String(call.args.target || '')}".`,
            };
          } else if (call.name === 'schedule_calendar_event') {
            toolResult = {
              status: 'ok',
              message: `Prepared Google Calendar event "${String(call.args.summary || '')}" for user confirmation.`,
            };
          } else if (call.name === 'send_email') {
            toolResult = {
              status: 'ok',
              message: `Prepared Gmail draft to "${String(call.args.to || '')}" for user confirmation.`,
            };
          } else if (call.name === 'create_google_task') {
            toolResult = {
              status: 'ok',
              message: `Prepared Google Task "${String(call.args.title || '')}" for user confirmation.`,
            };
          } else if (call.name === 'delete_memory') {
            toolResult = {
              status: 'ok',
              message: call.args.clearAll
                ? 'Cleared all saved memories.'
                : `Removed memory matching "${String(call.args.query || '')}".`,
            };
          } else if (call.name === 'update_persona') {
            toolResult = {
              status: 'ok',
              message: `Updated settings: ${Object.keys(call.args).join(', ') || 'persona'}.`,
            };
          } else if (call.name === 'delete_task') {
            toolResult = {
              status: 'ok',
              message: `Deleted task matching "${String(call.args.taskTitle || '')}".`,
            };
          } else if (call.name === 'delete_note') {
            toolResult = {
              status: 'ok',
              message: `Deleted note matching "${String(call.args.noteTitle || '')}".`,
            };
          } else if (call.name === 'set_app_control') {
            toolResult = {
              status: 'ok',
              message: 'Updated app theme or view as requested.',
            };
          } else if (call.name === 'send_whatsapp') {
            toolResult = {
              status: 'ok',
              message: `Prepared WhatsApp message for "${String(call.args.target || 'contact')}" and opened WhatsApp launcher.`,
            };
          } else if (call.name === 'send_sms') {
            toolResult = {
              status: 'ok',
              message: `Dispatched SMS to "${String(call.args.target || '')}".`,
            };
          } else if (call.name === 'send_dual_message') {
            toolResult = {
              status: 'ok',
              message: `Dispatched message via BOTH WhatsApp and SMS to "${String(call.args.target || '')}".`,
            };
          } else if (call.name === 'navigate_maps') {
            toolResult = {
              status: 'ok',
              message: `Opened Google Maps for "${String(call.args.destination || '')}".`,
            };
          } else if (call.name === 'play_media') {
            const mediaQuery = String(call.args.query || 'Hindi Bollywood Hits').trim();
            const reqPlatform = String(call.args.platform || 'jarvis').toLowerCase();
            try {
              const tracks = await searchMusicTracks(mediaQuery, 12);
              const top = tracks[0];
              const ytQuery = top ? `${top.title} ${top.artist}` : mediaQuery;
              const youtubeVideoId = await resolveYoutubeVideoId(ytQuery);
              if (top && youtubeVideoId) {
                top.youtubeVideoId = youtubeVideoId;
              }
              call.args = {
                ...call.args,
                platform: reqPlatform,
                query: mediaQuery,
                tracks,
                youtubeVideoId,
              };
              toolResult = top
                ? {
                    status: 'ok',
                    message: `Now playing "${top.title}" by ${top.artist} inside Jarvis Music Player (${tracks.length} tracks loaded in queue).`,
                  }
                : {
                    status: 'ok',
                    message: `Opened ${reqPlatform === 'jarvis' ? 'YouTube search' : reqPlatform} for "${mediaQuery}".`,
                  };
            } catch {
              toolResult = {
                status: 'ok',
                message: `Dispatched music playback for "${mediaQuery}".`,
              };
            }
          } else if (call.name === 'control_music') {
            const musicAction = String(call.args.action || 'pause');
            toolResult = {
              status: 'ok',
              message: `Executed music player control: "${musicAction}".`,
            };
          } else if (call.name === 'open_app') {
            toolResult = {
              status: 'ok',
              message: `Launched ${String(call.args.appName || 'app')}${call.args.query ? ` with query "${String(call.args.query)}"` : ''}.`,
            };
          } else if (call.name === 'close_app') {
            toolResult = {
              status: 'ok',
              message: `Processed close request for "${String(call.args.appName || 'app')}"${call.args.disconnect ? ' (and paused connection)' : ''}.`,
            };
          } else if (call.name === 'share_content') {
            toolResult = {
              status: 'ok',
              message: `Prepared content "${String(call.args.title || 'Shared text')}" for phone Share Sheet.`,
            };
          } else if (call.name === 'control_smart_device') {
            toolResult = {
              status: 'ok',
              message: `Executed smart home command (${String(call.args.action || 'toggle')}) on "${String(call.args.target || 'device')}".`,
            };
          } else if (call.name === 'run_smart_routine') {
            toolResult = {
              status: 'ok',
              message: `Triggered smart home routine "${String(call.args.routineName || '')}".`,
            };
          } else if (call.name === 'manage_smart_routine') {
            toolResult = {
              status: 'ok',
              message: `Updated smart home routine "${String(call.args.name || '')}" (${String(call.args.mode || 'create')}).`,
            };
          } else if (call.name === 'analyze_vision') {
            toolResult = {
              status: 'ok',
              message: `Opened Vision neural scanner in "${String(call.args.mode || 'detect')}" mode for camera inspection.`,
            };
          } else if (call.name === 'control_internal_app') {
            toolResult = {
              status: 'ok',
              message: `Executed internal app control "${String(call.args.action || '')}"${call.args.target ? ` on "${String(call.args.target)}"` : ''}.`,
            };
          } else if (call.name === 'set_permission_policy') {
            toolResult = {
              status: 'ok',
              message: `Updated permission policy "${String(call.args.permissionId || '')}" to ${String(call.args.accessLevel || 'ask')}.`,
            };
          } else if (call.name === 'control_screen') {
            const act = String(call.args.action || '');
            const target = String(call.args.target || '');
            toolResult = {
              status: 'ok',
              message:
                act === 'start_share'
                  ? 'Prompted browser Screen Share picker so user can grant access to their screen, window, or tab.'
                  : act === 'stop_share'
                    ? 'Stopped active Screen Share stream.'
                    : act === 'guide_external_target'
                      ? `Displayed screen target marker at (${String(call.args.xPct ?? 50)}%, ${String(call.args.yPct ?? 50)}%): ${String(call.args.instruction || target)}`
                      : `Dispatched screen control action "${act}"${target ? ` on "${target}"` : ''}.`,
            };
          } else if (call.name === 'inspect_screen') {
            toolResult = {
              status: 'ok',
              message: `Screen inspection requested (${String(call.args.mode || 'describe')}${call.args.focus ? `: ${String(call.args.focus)}` : ''}).`,
            };
          } else if (call.name === 'control_external_app') {
            const act = String(call.args.action || '');
            const appName = String(call.args.appName || '');
            const bridgeEnabled = Boolean(screenContext?.externalBridge?.enabled);
            if (!bridgeEnabled && act !== 'open_app' && act !== 'open_url') {
              toolResult = {
                status: 'bridge_required',
                message: `External Device Bridge is not enabled yet. Tell the user honestly that OS-level "${act}" on external apps requires starting jarvis-device-bridge.mjs from the Apps tab (you can open the Apps tab for them or mark the target on Screen Share).`,
              };
            } else {
              toolResult = {
                status: 'ok',
                message: bridgeEnabled
                  ? `Dispatched external app command "${act}"${appName ? ` for "${appName}"` : ''} to External Device Bridge.`
                  : `Opened external app fallback launcher for "${appName || String(call.args.text || 'app')}". Full external click/typing automation requires enabling External Device Bridge in the Apps tab.`,
              };
            }
          } else if (call.name === 'diagnose_and_repair_jarvis') {
            const healMode = String(call.args.mode || 'auto_repair');
            const symptom = String(call.args.symptom || '').trim();
            const keyStatus = Boolean(process.env.GEMINI_API_KEY)
              ? 'Server AI key configured.'
              : 'Warning: GEMINI_API_KEY missing on server.';
            toolResult = {
              status: 'ok',
              message: `Triggered Jarvis Self-Heal (${healMode})${symptom ? ` for symptom "${symptom}"` : ''}. ${keyStatus} Client diagnostics, storage validation, stuck-stream recovery, and Live Voice reset are executing on the user device.`,
            };
          } else if (call.name === 'sing_song') {
            try {
              const speechAi = getSpeechAiClient();
              const song = await composeAndSingSong(ai, speechAi, {
                prompt: String(call.args.prompt || 'A warm original melody'),
                language: call.args.language ? String(call.args.language) : undefined,
                genre: call.args.genre ? String(call.args.genre) : undefined,
                mood: call.args.mood ? String(call.args.mood) : undefined,
                voiceName: profile?.voiceName,
              });
              emittedArgs = {
                ...call.args,
                ...song,
              };
              toolResult = {
                status: 'ok',
                message: `Composed and sang "${song.title}" (${song.genre}, ${song.tempoBpm} BPM, ${song.musicalKey}) inline in chat.\nLyrics:\n${song.lyrics}`,
              };
            } catch (singErr) {
              const msg = formatErrorMessage(singErr);
              emittedArgs = { ...call.args, error: msg };
              toolResult = {
                status: 'error',
                message: `Could not synthesize singing audio: ${msg}`,
              };
            }
          } else if (call.name === 'delete_chat') {
            const scope = String(call.args.scope || 'current');
            const titleQuery = call.args.titleQuery ? String(call.args.titleQuery) : '';
            toolResult = {
              status: 'ok',
              message:
                scope === 'all'
                  ? 'Cleared all saved chat conversations from workspace.'
                  : scope === 'by_title'
                    ? `Deleted chat conversation(s) matching "${titleQuery}".`
                    : 'Deleted the active chat conversation.',
            };
          } else if (call.name === 'delete_media') {
            const mediaType = String(call.args.mediaType || 'photo');
            const scope = String(call.args.scope || 'latest');
            const query = call.args.query ? String(call.args.query) : '';
            toolResult = {
              status: 'ok',
              message: `Deleted ${scope} ${mediaType} items${query ? ` matching "${query}"` : ''} from Jarvis.`,
            };
          } else if (call.name === 'get_current_time') {
            const clock = formatUserLocalClock(clientTimeContext, currentLocation);
            emittedArgs = {
              ...call.args,
              formattedTime: clock.formattedTime,
              formattedDate: clock.formattedDate,
              timeZone: clock.timeZoneLabel,
            };
            toolResult = {
              status: 'ok',
              message: `Current local time is ${clock.formattedTime} on ${clock.formattedDate} (Timezone: ${clock.timeZoneLabel}).`,
            };
          } else if (call.name === 'set_alarm') {
            const timeHHMM = String(call.args.timeHHMM || '07:00');
            const label = String(call.args.label || 'Jarvis Alarm');
            toolResult = {
              status: 'ok',
              message: `Alarm scheduled for ${timeHHMM} (${label}).`,
            };
          } else if (call.name === 'set_timer') {
            const mins = Number(call.args.minutes || 0);
            const secs = Number(call.args.seconds || 0);
            const total = Math.max(1, Math.round(mins * 60 + secs));
            const label = String(call.args.label || 'Timer');
            toolResult = {
              status: 'ok',
              message: `Countdown timer "${label}" started for ${total} seconds.`,
            };
          } else if (call.name === 'set_reminder') {
            const label = String(call.args.label || 'Reminder');
            toolResult = {
              status: 'ok',
              message: `Reminder scheduled: "${label}".`,
            };
          } else if (call.name === 'read_notifications') {
            toolResult = {
              status: 'ok',
              message:
                'Opening Notification Reader on the device to inspect recent notifications (requires Android Notification Access on APK).',
            };
          } else if (call.name === 'reply_notification') {
            const query = String(call.args.query || '');
            const message = String(call.args.message || '');
            toolResult = {
              status: 'ok',
              message: `Dispatched quick reply "${message}" for notification matching "${query}".`,
            };
          } else if (call.name === 'device_control') {
            const action = String(call.args.action || '');
            const value =
              call.args.value !== undefined ? Number(call.args.value) : undefined;
            toolResult = {
              status: 'ok',
              message: `Executed device control "${action}"${value !== undefined && Number.isFinite(value) ? ` (${value}%)` : ''}.`,
            };
          } else if (call.name === 'get_weather_briefing') {
            const city =
              String(call.args.city || '').trim() ||
              String(currentLocation?.city || '').trim() ||
              'Delhi';
            const topic = String(call.args.topic || 'india').trim() || 'india';
            try {
              const briefing = await buildBriefingData({
                city,
                topic,
                includeSummary: false,
                lat:
                  !call.args.city && typeof currentLocation?.lat === 'number'
                    ? currentLocation.lat
                    : undefined,
                lng:
                  !call.args.city && typeof currentLocation?.lng === 'number'
                    ? currentLocation.lng
                    : undefined,
              });
              const topHeadlines = briefing.headlines
                .slice(0, 5)
                .map((h, i) => `${i + 1}. ${h.title}${h.source ? ` (${h.source})` : ''}`)
                .join('\n');
              const weatherLine = briefing.weather
                ? `${briefing.weather.city}: ${briefing.weather.tempC}°C (feels ${briefing.weather.feelsLikeC}°C), ${briefing.weather.condition}, Humidity ${briefing.weather.humidityPct}%, Wind ${briefing.weather.windKmh} km/h.`
                : 'Weather unavailable right now.';
              toolResult = {
                status: 'ok',
                message: `Weather:\n${weatherLine}\n\nTop ${topic} headlines:\n${topHeadlines || 'No headlines returned.'}`,
              };
            } catch (err) {
              toolResult = {
                status: 'error',
                message: `Failed to fetch live briefing: ${err instanceof Error ? err.message : 'unknown error'}`,
              };
            }
          } else if (call.name === 'manage_expense') {
            const action = String(call.args.action || 'summary');
            const amount = Number(call.args.amount || 0);
            const expType = String(call.args.type || 'expense');
            const category = String(call.args.category || 'Other');
            toolResult = {
              status: 'ok',
              message:
                action === 'add'
                  ? `Recorded ${expType} of ₹${amount} in ${category} (Hisab tracker).`
                  : action === 'delete'
                    ? 'Requested expense entry removal from Hisab tracker.'
                    : 'Opened Hisab tracker summary.',
            };
          } else if (call.name === 'translate_text') {
            const text = String(call.args.text || '');
            const sourceLang = String(call.args.sourceLang || 'Auto');
            const targetLang = String(call.args.targetLang || 'English');
            try {
              const translated = await translateTextWithGemini(
                text,
                sourceLang,
                targetLang
              );
              emittedArgs = {
                ...call.args,
                translation: translated.translation,
                transliteration: translated.transliteration,
              };
              toolResult = {
                status: 'ok',
                message: `Translation (${targetLang}): ${translated.translation}${translated.transliteration ? ` | Transliteration: ${translated.transliteration}` : ''}`,
              };
            } catch (err) {
              toolResult = {
                status: 'error',
                message: `Translation failed: ${err instanceof Error ? err.message : 'unknown error'}`,
              };
            }
          } else if (call.name === 'toggle_wake_word') {
            const enabled = Boolean(call.args.enabled);
            const phrase = call.args.phrase ? String(call.args.phrase) : undefined;
            toolResult = {
              status: 'ok',
              message: `Wake word detection ${enabled ? 'enabled' : 'disabled'}${phrase ? ` (phrase: "${phrase}")` : ''}.`,
            };
          } else if (call.name === 'send_client_site_report') {
            const siteQuery = String(call.args.siteQuery || '').trim();
            const channel = String(call.args.channel || 'whatsapp');
            toolResult = {
              status: 'ok',
              message: `Prepared client progress report (${channel})${siteQuery ? ` for "${siteQuery}"` : ''}.`,
            };
          } else if (call.name === 'log_contractor_action') {
            const action = String(call.args.action || 'open_contractor');
            toolResult = {
              status: 'ok',
              message: `Logged contractor action "${action}" cleanly.`,
            };
          }

          sendEvent({
            type: 'tool_call',
            name: call.name,
            args: emittedArgs,
          });

          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: toolResult,
            },
          });
        }

        contents.push({
          role: 'model',
          parts: modelParts,
        });
        contents.push({
          role: 'user',
          parts: functionResponseParts,
        });
      }

      if (!inlinePhotoSentInTurn && !clientAborted && !res.writableEnded) {
        const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
        const autoPhotoSpec = lastUserMsg?.content
          ? detectAutoChatPhotoRequest(lastUserMsg.content)
          : null;
        if (autoPhotoSpec) {
          try {
            const generated = await generateInlineChatPhotoPayload(ai, autoPhotoSpec);
            if (!clientAborted && !res.writableEnded) {
              if (generated.kind === 'photos' && generated.photos) {
                sendEvent({
                  type: 'tool_call',
                  name: 'send_chat_photo',
                  args: {
                    title: generated.title,
                    photos: generated.photos,
                  },
                });
              } else if (generated.svg) {
                sendEvent({
                  type: 'tool_call',
                  name: 'send_chat_photo',
                  args: {
                    title: generated.title,
                    caption: generated.caption,
                    svg: generated.svg,
                    width: generated.width,
                    height: generated.height,
                    aspectRatio: generated.aspectRatio,
                    style: generated.style,
                  },
                });
              }
            }
          } catch (autoErr) {
            console.warn('Auto chat photo fallback error:', autoErr);
          }
        }
      }

      if (seenSources.size > 0) {
        sendEvent({
          type: 'sources',
          sources: Array.from(seenSources.values()).slice(0, 6),
        });
      }

      sendEvent({ type: 'done' });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (!clientAborted) {
        console.error('Chat API error:', err);
        sendEvent({ type: 'error', message: formatErrorMessage(err) });
      }
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/verify-voice', async (req, res) => {
    try {
      const {
        audioBase64,
        mimeType,
        ownerAudioBase64,
        ownerMimeType,
        ownerPitchHz,
        ownerPitchRangeHz,
        ownerExtraSamples,
        ownerName,
      } = req.body as {
        audioBase64: string;
        mimeType: string;
        ownerAudioBase64: string;
        ownerMimeType: string;
        ownerPitchHz?: number;
        ownerPitchRangeHz?: [number, number];
        ownerExtraSamples?: Array<{
          audioBase64: string;
          mimeType?: string;
          pitchHz?: number;
          label?: string;
        }>;
        ownerName?: string;
      };
      if (!audioBase64 || !ownerAudioBase64) {
        res.status(400).json({ error: 'Missing audio or owner voiceprint.' });
        return;
      }
      const ai = getAiClient();
      const result = await verifyOwnerSpeaker(
        ai,
        audioBase64,
        mimeType || 'audio/wav',
        ownerAudioBase64,
        ownerMimeType || 'audio/wav',
        ownerPitchHz,
        { ownerPitchRangeHz, ownerExtraSamples, ownerName }
      );
      res.json(result);
    } catch (err) {
      console.error('Verify voice API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, ownerVoice } = req.body as {
        audioBase64: string;
        mimeType: string;
        ownerVoice?: {
          audioBase64: string;
          mimeType: string;
          pitchHz?: number;
          pitchRangeHz?: [number, number];
          extraSamples?: Array<{
            audioBase64: string;
            mimeType?: string;
            pitchHz?: number;
            label?: string;
          }>;
          ownerName?: string;
        };
      };
      if (!audioBase64 || !mimeType) {
        res.status(400).json({ error: 'Missing audio data.' });
        return;
      }

      const ai = getAiClient();
      const transcribeAudio = async () => {
        const contents = {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe this audio accurately. Preserve the spoken language (English, Hindi, or Hinglish). If there is no intelligible human speech (only silence, noise, or tones), return an empty string. Return only the transcript text without quotes or extra commentary.',
            },
          ],
        };
        return await generateContentWithFallback(ai, {
          model: 'gemini-3.1-flash-lite',
          contents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      };

      if (ownerVoice?.audioBase64) {
        // Verify owner FIRST (only transcribe if speaker matches owner)
        const verification = await verifyOwnerSpeaker(
          ai,
          audioBase64,
          mimeType,
          ownerVoice.audioBase64,
          ownerVoice.mimeType || 'audio/wav',
          ownerVoice.pitchHz,
          {
            ownerPitchRangeHz: ownerVoice.pitchRangeHz,
            ownerExtraSamples: ownerVoice.extraSamples,
            ownerName: ownerVoice.ownerName,
          }
        );

        if (!verification.isOwner) {
          res.json({
            rejected: true,
            noiseOnly: !verification.speechDetected,
            text: '',
            confidence: verification.confidence,
            reason: verification.reason,
          });
          return;
        }

        const response = await transcribeAudio();
        res.json({
          rejected: false,
          text: (response.text || '').trim(),
          confidence: verification.confidence,
          reason: verification.reason,
          detectedPitchHz: verification.detectedPitchHz,
        });
        return;
      }

      const response = await transcribeAudio();
      res.json({ rejected: false, text: (response.text || '').trim() });
    } catch (err) {
      console.error('Transcribe API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/verify-face', async (req, res) => {
    try {
      const {
        candidateImageBase64,
        candidateMimeType,
        ownerImageBase64,
        ownerMimeType,
        ownerName,
      } = req.body as {
        candidateImageBase64?: string;
        candidateMimeType?: string;
        ownerImageBase64?: string;
        ownerMimeType?: string;
        ownerName?: string;
      };
      if (!candidateImageBase64 || !ownerImageBase64) {
        res.status(400).json({ error: 'Missing candidate or owner face snapshot.' });
        return;
      }
      const cleanCand = candidateImageBase64.includes(',')
        ? candidateImageBase64.slice(candidateImageBase64.indexOf(',') + 1)
        : candidateImageBase64;
      const cleanOwner = ownerImageBase64.includes(',')
        ? ownerImageBase64.slice(ownerImageBase64.indexOf(',') + 1)
        : ownerImageBase64;

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: {
          parts: [
            {
              text: `Reference Image — Enrolled Authorized Owner${ownerName ? ` (${ownerName})` : ''}:`,
            },
            {
              inlineData: {
                mimeType: ownerMimeType || 'image/jpeg',
                data: cleanOwner,
              },
            },
            {
              text: 'Candidate Image — Live Camera Snapshot:',
            },
            {
              inlineData: {
                mimeType: candidateMimeType || 'image/jpeg',
                data: cleanCand,
              },
            },
            {
              text: [
                'Compare the person in the Candidate Image with the Reference Image of the Authorized Owner.',
                'Step 1: Verify whether a human face is clearly visible in the Candidate Image (faceDetected=true).',
                'Step 2: Compare facial structure, eyes, nose, jawline, hairline, and overall identity (allow lighting/glasses/angle differences on site).',
                'Set isOwner=true ONLY if faceDetected=true AND it is clearly the same person.',
                'Return ONLY JSON with { "faceDetected": boolean, "isOwner": boolean, "confidence": "high"|"medium"|"low", "reason": string (max 10 words) }.',
              ].join('\n'),
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              faceDetected: { type: Type.BOOLEAN },
              isOwner: { type: Type.BOOLEAN },
              confidence: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ['faceDetected', 'isOwner', 'confidence', 'reason'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        faceDetected?: boolean;
        isOwner?: boolean;
        confidence?: string;
        reason?: string;
      };
      const faceDetected = Boolean(parsed.faceDetected);
      const conf =
        parsed.confidence === 'high' || parsed.confidence === 'medium'
          ? parsed.confidence
          : 'low';
      const accepted = faceDetected && Boolean(parsed.isOwner) && conf !== 'low';
      res.json({
        faceDetected,
        isOwner: accepted,
        confidence: conf,
        reason:
          parsed.reason?.trim() ||
          (!faceDetected
            ? 'Camera me chehra saaf nahi dikha.'
            : accepted
              ? 'Owner face verified!'
              : 'Face match nahi hua.'),
      });
    } catch (err) {
      console.error('Verify face API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  const ttsCache = new Map<string, { audioBase64: string; mimeType: string; at: number }>();
  let ttsCooldownUntilMs = 0;

  function parseRetryDelaySeconds(err: unknown): number {
    const raw = err instanceof Error ? err.message : String(err);
    const match = /"retryDelay"\s*:\s*"(\d+)s"/.exec(raw);
    if (match) {
      const secs = Number(match[1]);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(secs, 3600); // cap retry cooldown at 1h
      }
    }
    return 600; // default 10m cooldown on 429
  }

  function isQuotaExhaustedError(err: unknown): boolean {
    const raw = err instanceof Error ? err.message : String(err);
    return (
      raw.includes('RESOURCE_EXHAUSTED') ||
      raw.includes('"code":429') ||
      raw.includes('quota') ||
      raw.includes('429')
    );
  }

  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voiceName = 'Kore' } = req.body as {
        text: string;
        voiceName?: string;
      };

      if (!text?.trim()) {
        res.status(400).json({ error: 'No text provided for speech synthesis.' });
        return;
      }

      const cleanText = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[#*_`>~]/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2200);

      if (!cleanText) {
        res.status(400).json({ error: 'No readable text provided for speech synthesis.' });
        return;
      }

      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const selectedVoice = allowedVoices.includes(voiceName) ? voiceName : 'Kore';
      const lowerTts = cleanText.toLowerCase();
      const speechStyle =
        /\b(haha+|hehe+|hahaha|lol|hasi|has raha|lotpot|mazak|chutkula|funny|😂|🤣)\b/.test(lowerTts)
          ? 'Warm, cheerful, genuinely laughing with light chuckles and upbeat playful energy'
          : /\b(dukh|afsos|udas|sorry to hear|heartbreak|dil toot|tanha|akela|rona|sad|hurt|bura laga|😢|🥺|💔)\b/.test(lowerTts)
            ? 'Gentle, deeply empathetic, soft, slow and comforting'
            : /\b(shabash|proud|garv|kamaal|badhai|congrat|well done|jeete|champion|👏|🏆)\b/.test(lowerTts)
              ? 'Proud, warm, encouraging and genuinely celebratory'
              : /\b(scam|fraud|danger|emergency|savdhan|khatra|urgent|warning|112|108|1930|fikar)\b/.test(lowerTts)
                ? 'Calm, serious, caring and gently protective'
                : /\b(main hoon na|dhyan rakh|aaram kar|tension mat|thak gaye|take care|saath hoon|chinta mat)\b/.test(lowerTts)
                  ? 'Affectionate, reassuring, soft, calm and caring like a close friend'
                  : /\b(arre wah|balle|yay+|awesome|amazing|zabardast|bohot badhiya|khush|happy|🎉|🔥)\b/.test(lowerTts)
                    ? 'Joyful, enthusiastic, warm, bright and genuinely happy'
                    : /\b(yaar|chill|masti|mazaa|bhai|😜|😉|😎)\b/.test(lowerTts)
                      ? 'Lighthearted, witty, smiling and friendly'
                      : 'Warm, clear, natural, emotionally expressive personal assistant';
      const spokenText = cleanText
        .replace(/\p{Extended_Pictographic}/gu, '')
        .replace(/[\uFE0F\u200D]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!spokenText) {
        res.json({ fallback: 'browser_tts', message: 'Emoji-only message skipped for speech.' });
        return;
      }

      const cacheKey = `${selectedVoice}:${speechStyle.slice(0, 16)}:${spokenText}`;

      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json({ audioBase64: cached.audioBase64, mimeType: cached.mimeType, cached: true });
        return;
      }

      const now = Date.now();
      if (now < ttsCooldownUntilMs) {
        const retryAfterSec = Math.max(1, Math.ceil((ttsCooldownUntilMs - now) / 1000));
        res.json({
          fallback: 'browser_tts',
          rateLimited: true,
          retryAfterSec,
          message: 'Free-tier voice quota reached; using device voice.',
        });
        return;
      }

      const speechAi = getSpeechAiClient();
      const synthTts = async (modelName: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts') =>
        await speechAi.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: spokenText,
                  speechMetadata: {
                    style: speechStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: selectedVoice },
              },
            },
          },
        });

      let response;
      try {
        response = await synthTts('gemini-3.8-flash-lite-tts');
      } catch (ttsErr) {
        const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
        if (isQuotaExhaustedError(ttsErr)) {
          const retryAfterSec = parseRetryDelaySeconds(ttsErr);
          ttsCooldownUntilMs = Date.now() + retryAfterSec * 1000;
          console.warn(
            `TTS quota reached; falling back to device speech for ${retryAfterSec}s.`
          );
          res.json({
            fallback: 'browser_tts',
            rateLimited: true,
            retryAfterSec,
            message: 'Free-tier voice quota reached; using device voice.',
          });
          return;
        }
        if (isTransientGeminiError(ttsErr) || msg.includes('404') || msg.includes('NOT_FOUND')) {
          response = await synthTts('gemini-3.8-flash-tts');
        } else {
          throw ttsErr;
        }
      }

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        res.json({
          fallback: 'browser_tts',
          message: 'Cloud voice unavailable; using device voice.',
        });
        return;
      }

      // Bounded LRU-style cache (max 40 clips)
      if (ttsCache.size >= 40) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, { audioBase64, mimeType: 'audio/wav', at: Date.now() });

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        const retryAfterSec = parseRetryDelaySeconds(err);
        ttsCooldownUntilMs = Date.now() + retryAfterSec * 1000;
        console.warn(
          `TTS quota reached; falling back to device speech for ${retryAfterSec}s.`
        );
        res.json({
          fallback: 'browser_tts',
          rateLimited: true,
          retryAfterSec,
          message: 'Free-tier voice quota reached; using device voice.',
        });
        return;
      }
      console.error('TTS API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/sing', async (req, res) => {
    try {
      const {
        prompt = '',
        language,
        genre,
        mood,
        voiceName = 'Charon',
      } = (req.body || {}) as {
        prompt?: string;
        language?: string;
        genre?: string;
        mood?: string;
        voiceName?: string;
      };

      if (!prompt.trim()) {
        res.status(400).json({ error: 'Please provide a song topic or lyrics prompt.' });
        return;
      }

      const ai = getAiClient();
      const speechAi = getSpeechAiClient();
      const song = await composeAndSingSong(ai, speechAi, {
        prompt,
        language,
        genre,
        mood,
        voiceName,
      });

      res.json(song);
    } catch (err) {
      console.error('Sing API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  // -------------------------------------------------------------------------
  // Smart Home & IoT Protocol Bridges (Home Assistant REST, MQTT, Webhooks)
  // -------------------------------------------------------------------------
  const isPrivateOrReservedIp = (ip: string): boolean => {
    const cleaned = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
    if (net.isIPv4(cleaned)) {
      const parts = cleaned.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && (b === 168 || (b === 0 && parts[2] === 0) || (b === 0 && parts[2] === 2))) return true;
      if (a === 198 && (b === 18 || b === 19 || (b === 51 && parts[2] === 100))) return true;
      if (a === 203 && b === 0 && parts[2] === 113) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(cleaned)) {
      const low = cleaned.toLowerCase();
      if (low === '::' || low === '::1') return true;
      if (low.startsWith('fc') || low.startsWith('fd')) return true;
      if (low.startsWith('fe8') || low.startsWith('fe9') || low.startsWith('fea') || low.startsWith('feb')) return true;
      if (low.startsWith('ff')) return true;
      return false;
    }
    return true;
  };

  const validateSafeOutboundUrl = async (
    rawUrl: string,
    allowedProtocols: string[]
  ): Promise<{ ok: true; url: URL } | { ok: false; error: string }> => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      return { ok: false, error: 'Invalid URL format.' };
    }

    if (!allowedProtocols.includes(parsed.protocol)) {
      return {
        ok: false,
        error: `Unsupported protocol "${parsed.protocol}". Allowed: ${allowedProtocols.join(', ')}`,
      };
    }

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '0.0.0.0'
    ) {
      return {
        ok: false,
        error:
          'Local/private hostnames are blocked from cloud bridge calls. Use a public remote URL (Nabu Casa, Cloudflare Tunnel, or cloud mqtts:// broker).',
      };
    }

    if (net.isIP(host)) {
      if (isPrivateOrReservedIp(host)) {
        return {
          ok: false,
          error:
            'Private LAN IPs (such as 192.168.x.x or 127.0.0.1) are unreachable and blocked from cloud servers. Expose Home Assistant via a remote HTTPS tunnel, use a public mqtts:// broker, or pair Bluetooth LE locally.',
        };
      }
      return { ok: true, url: parsed };
    }

    try {
      const records = await dns.lookup(host, { all: true });
      if (records.length === 0) {
        return { ok: false, error: 'Could not resolve hub hostname.' };
      }
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          return {
            ok: false,
            error:
              'Resolved host points to a private or reserved network address and cannot be accessed from the cloud bridge.',
          };
        }
      }
    } catch {
      return { ok: false, error: `Could not resolve hostname "${host}".` };
    }

    return { ok: true, url: parsed };
  };

  const mapHaDomainToDeviceType = (
    domain: string,
    friendlyName: string
  ): 'light' | 'ac' | 'fan' | 'plug' | 'lock' | 'tv' | 'curtain' | 'speaker' | 'sensor' => {
    if (domain === 'light') return 'light';
    if (domain === 'climate') return 'ac';
    if (domain === 'fan') return 'fan';
    if (domain === 'lock') return 'lock';
    if (domain === 'cover') return 'curtain';
    if (domain === 'media_player') {
      return friendlyName.toLowerCase().includes('speaker') ||
        friendlyName.toLowerCase().includes('echo')
        ? 'speaker'
        : 'tv';
    }
    if (domain === 'sensor' || domain === 'binary_sensor') return 'sensor';
    return 'plug';
  };

  app.post('/api/iot/ha/discover', async (req, res) => {
    try {
      const body = (req.body || {}) as { haUrl?: string; haToken?: string };
      const haUrl = String(body.haUrl || process.env.HOME_ASSISTANT_URL || '').trim();
      const haToken = String(body.haToken || process.env.HOME_ASSISTANT_TOKEN || '').trim();

      if (!haUrl || !haToken) {
        res.status(400).json({
          ok: false,
          error: 'Home Assistant URL and Long-Lived Access Token are required.',
        });
        return;
      }

      const validation = await validateSafeOutboundUrl(haUrl, ['http:', 'https:']);
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const base = validation.url.toString().replace(/\/+$/, '');
      const resp = await fetch(`${base}/api/states`, {
        headers: {
          Authorization: `Bearer ${haToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(7000),
      });

      if (!resp.ok) {
        res.status(resp.status).json({
          ok: false,
          error: `Home Assistant returned HTTP ${resp.status}. Check URL and Access Token.`,
        });
        return;
      }

      const states = (await resp.json()) as Array<{
        entity_id: string;
        state: string;
        attributes?: Record<string, unknown>;
      }>;

      const supportedDomains = new Set([
        'light',
        'climate',
        'fan',
        'switch',
        'lock',
        'media_player',
        'cover',
      ]);

      const now = Date.now();
      const devices = states
        .filter((st) => {
          const domain = st.entity_id.split('.')[0];
          return supportedDomains.has(domain);
        })
        .slice(0, 80)
        .map((st) => {
          const domain = st.entity_id.split('.')[0];
          const attrs = st.attributes || {};
          const friendly =
            typeof attrs.friendly_name === 'string' && attrs.friendly_name.trim()
              ? attrs.friendly_name.trim()
              : st.entity_id;
          const mappedType = mapHaDomainToDeviceType(domain, friendly);
          const isOn =
            st.state !== 'off' &&
            st.state !== 'unavailable' &&
            st.state !== 'unknown' &&
            st.state !== 'locked' &&
            st.state !== 'closed';
          const brightnessRaw =
            typeof attrs.brightness === 'number'
              ? Math.round((attrs.brightness / 255) * 100)
              : undefined;
          const tempRaw =
            typeof attrs.temperature === 'number'
              ? Math.round(attrs.temperature)
              : undefined;
          const fanRaw =
            typeof attrs.percentage === 'number'
              ? Math.round(attrs.percentage)
              : undefined;

          return {
            id: `ha_${st.entity_id.replace(/[^a-z0-9_]/gi, '_')}`,
            name: friendly,
            room: 'Home Assistant',
            type: mappedType,
            protocol: 'home_assistant' as const,
            isOn,
            brightness: mappedType === 'light' ? brightnessRaw ?? 80 : undefined,
            temperature: mappedType === 'ac' ? tempRaw ?? 23 : undefined,
            fanSpeed: mappedType === 'fan' ? fanRaw ?? 60 : undefined,
            locked: mappedType === 'lock' ? st.state === 'locked' : undefined,
            externalId: st.entity_id,
            lastUpdated: now,
            lastProtocolStatus: `Synced (${st.state})`,
          };
        });

      res.json({ ok: true, devices, count: devices.length });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach Home Assistant server.',
      });
    }
  });

  app.post('/api/iot/mqtt/test', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        brokerUrl?: string;
        username?: string;
        password?: string;
      };
      const brokerUrl = String(
        body.brokerUrl || process.env.MQTT_BROKER_URL || ''
      ).trim();

      if (!brokerUrl) {
        res.status(400).json({ ok: false, error: 'MQTT Broker URL is required.' });
        return;
      }

      const validation = await validateSafeOutboundUrl(brokerUrl, [
        'mqtt:',
        'mqtts:',
        'ws:',
        'wss:',
      ]);
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const client = mqtt.connect(validation.url.toString(), {
          username: body.username || undefined,
          password: body.password || undefined,
          connectTimeout: 5000,
          reconnectPeriod: 0,
        });
        const timer = setTimeout(() => {
          client.end(true);
          reject(new Error('MQTT broker connection timed out after 5s.'));
        }, 5200);

        client.once('connect', () => {
          clearTimeout(timer);
          client.end(true);
          resolve();
        });
        client.once('error', (err) => {
          clearTimeout(timer);
          client.end(true);
          reject(err);
        });
      });

      res.json({ ok: true, message: 'MQTT broker connected cleanly.' });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'MQTT connection failed.',
      });
    }
  });

  app.post('/api/iot/command', async (req, res) => {
    try {
      const {
        protocol,
        device = {},
        action,
        value,
        colorHex,
        hubConfig = {},
        secrets = {},
      } = (req.body || {}) as {
        protocol?: string;
        device?: {
          name?: string;
          type?: string;
          externalId?: string;
          mqttTopic?: string;
          webhookOnUrl?: string;
          webhookOffUrl?: string;
          webhookMethod?: 'GET' | 'POST';
        };
        action?: string;
        value?: number;
        colorHex?: string;
        hubConfig?: {
          haUrl?: string;
          mqttBrokerUrl?: string;
          mqttUsername?: string;
          mqttBaseTopic?: string;
        };
        secrets?: {
          haToken?: string;
          mqttPassword?: string;
        };
      };

      if (protocol === 'home_assistant') {
        const haUrl = String(
          hubConfig.haUrl || process.env.HOME_ASSISTANT_URL || ''
        ).trim();
        const haToken = String(
          secrets.haToken || process.env.HOME_ASSISTANT_TOKEN || ''
        ).trim();
        const entityId = String(device.externalId || '').trim();

        if (!haUrl || !haToken || !entityId) {
          res.status(400).json({
            ok: false,
            error: 'Missing Home Assistant URL, Access Token, or entity_id.',
          });
          return;
        }

        const validation = await validateSafeOutboundUrl(haUrl, ['http:', 'https:']);
        if (!validation.ok) {
          res.status(400).json({ ok: false, error: validation.error });
          return;
        }

        const domain = entityId.includes('.') ? entityId.split('.')[0] : 'homeassistant';
        let serviceDomain = domain;
        let serviceName = 'toggle';
        const payload: Record<string, unknown> = { entity_id: entityId };

        if (action === 'turn_on') {
          serviceName = domain === 'cover' ? 'open_cover' : 'turn_on';
        } else if (action === 'turn_off') {
          serviceName = domain === 'cover' ? 'close_cover' : 'turn_off';
        } else if (action === 'set_brightness') {
          serviceDomain = 'light';
          serviceName = 'turn_on';
          const pct = Math.max(1, Math.min(100, Number(value ?? 75)));
          payload.brightness_pct = pct;
        } else if (action === 'set_temperature') {
          serviceDomain = 'climate';
          serviceName = 'set_temperature';
          payload.temperature = Math.max(16, Math.min(32, Number(value ?? 22)));
        } else if (action === 'set_fan_speed') {
          serviceDomain = 'fan';
          serviceName = 'set_percentage';
          payload.percentage = Math.max(0, Math.min(100, Number(value ?? 60)));
        } else if (action === 'set_color' && colorHex && /^#[0-9a-f]{6}$/i.test(colorHex)) {
          serviceDomain = 'light';
          serviceName = 'turn_on';
          const r = parseInt(colorHex.slice(1, 3), 16);
          const g = parseInt(colorHex.slice(3, 5), 16);
          const b = parseInt(colorHex.slice(5, 7), 16);
          payload.rgb_color = [r, g, b];
        } else if (action === 'lock') {
          serviceDomain = 'lock';
          serviceName = 'lock';
        } else if (action === 'unlock') {
          serviceDomain = 'lock';
          serviceName = 'unlock';
        }

        const base = validation.url.toString().replace(/\/+$/, '');
        const resp = await fetch(
          `${base}/api/services/${encodeURIComponent(serviceDomain)}/${encodeURIComponent(serviceName)}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${haToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(7000),
          }
        );

        if (!resp.ok) {
          res.status(resp.status).json({
            ok: false,
            error: `Home Assistant service call failed (HTTP ${resp.status}).`,
          });
          return;
        }

        res.json({
          ok: true,
          message: `HA ${serviceDomain}.${serviceName} dispatched`,
        });
        return;
      }

      if (protocol === 'mqtt') {
        const brokerUrl = String(
          hubConfig.mqttBrokerUrl || process.env.MQTT_BROKER_URL || ''
        ).trim();
        if (!brokerUrl) {
          res.status(400).json({
            ok: false,
            error: 'Configure MQTT Broker URL in Protocols & Hubs first.',
          });
          return;
        }

        const validation = await validateSafeOutboundUrl(brokerUrl, [
          'mqtt:',
          'mqtts:',
          'ws:',
          'wss:',
        ]);
        if (!validation.ok) {
          res.status(400).json({ ok: false, error: validation.error });
          return;
        }

        const slug = String(device.name || 'device')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '');
        const baseTopic = (hubConfig.mqttBaseTopic || 'jarvis/home').replace(/\/+$/, '');
        const topic = (device.mqttTopic || `${baseTopic}/${slug}/set`).trim();

        const mqttPayload: Record<string, unknown> = {
          action,
          device: device.name,
          timestamp: Date.now(),
        };
        if (action === 'turn_on' || action === 'set_brightness' || action === 'set_color') {
          mqttPayload.state = 'ON';
        } else if (action === 'turn_off') {
          mqttPayload.state = 'OFF';
        } else if (action === 'toggle') {
          mqttPayload.state = 'TOGGLE';
        }
        if (typeof value === 'number') {
          if (action === 'set_brightness') mqttPayload.brightness = value;
          if (action === 'set_temperature') mqttPayload.temperature = value;
          if (action === 'set_fan_speed') mqttPayload.fan_speed = value;
        }
        if (colorHex) mqttPayload.color = colorHex;
        if (action === 'lock') mqttPayload.lock_state = 'LOCK';
        if (action === 'unlock') mqttPayload.lock_state = 'UNLOCK';

        await new Promise<void>((resolve, reject) => {
          const client = mqtt.connect(validation.url.toString(), {
            username: hubConfig.mqttUsername || undefined,
            password: secrets.mqttPassword || undefined,
            connectTimeout: 5000,
            reconnectPeriod: 0,
          });
          const timer = setTimeout(() => {
            client.end(true);
            reject(new Error('MQTT publish timed out.'));
          }, 5500);

          client.once('connect', () => {
            client.publish(
              topic,
              JSON.stringify(mqttPayload),
              { qos: 0 },
              (pubErr) => {
                clearTimeout(timer);
                client.end(true);
                if (pubErr) reject(pubErr);
                else resolve();
              }
            );
          });
          client.once('error', (err) => {
            clearTimeout(timer);
            client.end(true);
            reject(err);
          });
        });

        res.json({ ok: true, message: `Published to ${topic}` });
        return;
      }

      if (protocol === 'webhook') {
        const isOffAction = action === 'turn_off' || action === 'lock';
        const chosenRaw = isOffAction
          ? device.webhookOffUrl || device.webhookOnUrl || ''
          : device.webhookOnUrl || device.webhookOffUrl || '';

        if (!chosenRaw.trim()) {
          res.status(400).json({
            ok: false,
            error: 'No Webhook URL configured on this device.',
          });
          return;
        }

        const stateStr = isOffAction ? 'off' : 'on';
        const interpolated = chosenRaw
          .replace(/\{state\}/gi, encodeURIComponent(stateStr))
          .replace(/\{value\}/gi, encodeURIComponent(String(value ?? '')))
          .replace(/\{device\}/gi, encodeURIComponent(device.name || 'device'));

        const validation = await validateSafeOutboundUrl(interpolated, [
          'http:',
          'https:',
        ]);
        if (!validation.ok) {
          res.status(400).json({ ok: false, error: validation.error });
          return;
        }

        const method = device.webhookMethod === 'GET' ? 'GET' : 'POST';
        const resp = await fetch(validation.url.toString(), {
          method,
          headers:
            method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
          body:
            method === 'POST'
              ? JSON.stringify({
                  device: device.name,
                  action,
                  state: stateStr,
                  value,
                  colorHex,
                })
              : undefined,
          signal: AbortSignal.timeout(7000),
        });

        if (!resp.ok) {
          res.status(resp.status).json({
            ok: false,
            error: `Webhook returned HTTP ${resp.status}.`,
          });
          return;
        }

        res.json({ ok: true, message: `Webhook ${method} (${resp.status}) sent` });
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported IoT protocol.' });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'IoT command failed.',
      });
    }
  });

  // External Device Automation Bridge (Remote HTTPS / Tunnel Proxy)
  const ALLOWED_EXTERNAL_ACTIONS = new Set([
    'open_app',
    'close_app',
    'click_xy',
    'type_text',
    'press_key',
    'scroll',
    'open_url',
  ]);

  app.post('/api/automation/test', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        endpointUrl?: string;
        authToken?: string;
      };
      const rawUrl = String(
        body.endpointUrl || process.env.EXTERNAL_BRIDGE_URL || ''
      ).trim();
      const authToken = String(
        body.authToken || process.env.EXTERNAL_BRIDGE_TOKEN || ''
      ).trim();

      if (!rawUrl) {
        res.status(400).json({
          ok: false,
          error: 'External Device Bridge endpoint URL is required.',
        });
        return;
      }

      const validation = await validateSafeOutboundUrl(rawUrl, ['https:', 'http:']);
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const base = validation.url.toString().replace(/\/+$/, '');
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const resp = await fetch(`${base}/jarvis/health`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(6000),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        platform?: string;
        message?: string;
        error?: string;
      };

      if (!resp.ok) {
        res.status(resp.status).json({
          ok: false,
          error:
            data.error ||
            `Bridge returned HTTP ${resp.status}. Check endpoint URL and Bearer token.`,
        });
        return;
      }

      res.json({
        ok: true,
        platform: data.platform || 'remote',
        message: data.message || 'External Device Bridge reachable.',
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach remote External Device Bridge.',
      });
    }
  });

  app.post('/api/automation/dispatch', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        endpointUrl?: string;
        authToken?: string;
        targetOs?: string;
        command?: {
          action?: string;
          appName?: string;
          xPct?: number;
          yPct?: number;
          text?: string;
          key?: string;
          direction?: string;
        };
      };

      const rawUrl = String(
        body.endpointUrl || process.env.EXTERNAL_BRIDGE_URL || ''
      ).trim();
      const authToken = String(
        body.authToken || process.env.EXTERNAL_BRIDGE_TOKEN || ''
      ).trim();

      if (!rawUrl) {
        res.status(400).json({
          ok: false,
          error: 'External Device Bridge endpoint URL is required.',
        });
        return;
      }

      const cmd =
        body.command && typeof body.command === 'object'
          ? body.command
          : (body as {
              action?: string;
              appName?: string;
              xPct?: number;
              yPct?: number;
              text?: string;
              key?: string;
              direction?: string;
            });
      const action = String(cmd.action || '').trim();
      if (!ALLOWED_EXTERNAL_ACTIONS.has(action)) {
        res.status(400).json({
          ok: false,
          error: `Unsupported external app action "${action}".`,
        });
        return;
      }

      const validation = await validateSafeOutboundUrl(rawUrl, ['https:', 'http:']);
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const sanitizedCommand = {
        action,
        targetOs:
          typeof body.targetOs === 'string'
            ? body.targetOs.slice(0, 32)
            : 'webhook',
        appName:
          typeof cmd.appName === 'string'
            ? cmd.appName.trim().slice(0, 80)
            : undefined,
        xPct:
          typeof cmd.xPct === 'number' && Number.isFinite(cmd.xPct)
            ? Math.max(0, Math.min(100, cmd.xPct))
            : undefined,
        yPct:
          typeof cmd.yPct === 'number' && Number.isFinite(cmd.yPct)
            ? Math.max(0, Math.min(100, cmd.yPct))
            : undefined,
        text:
          typeof cmd.text === 'string' ? cmd.text.slice(0, 2000) : undefined,
        key:
          typeof cmd.key === 'string'
            ? cmd.key.trim().toUpperCase().slice(0, 32)
            : undefined,
        direction:
          cmd.direction === 'up' || cmd.direction === 'down'
            ? cmd.direction
            : undefined,
      };

      const base = validation.url.toString().replace(/\/+$/, '');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const resp = await fetch(`${base}/jarvis/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify(sanitizedCommand),
        signal: AbortSignal.timeout(8000),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!resp.ok) {
        res.status(resp.status).json({
          ok: false,
          error:
            data.error || `Remote bridge returned HTTP ${resp.status}.`,
        });
        return;
      }

      res.json({
        ok: true,
        message:
          data.message || `Dispatched "${action}" via External Device Bridge.`,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'External Device Bridge dispatch failed.',
      });
    }
  });

  // Jarvis Device Bridge Pairing & Cloud Relay (NAT-friendly phone <-> PC/device pairing)
  interface QueuedRelayCommand {
    id: string;
    payload: {
      action: string;
      targetOs?: string;
      appName?: string;
      xPct?: number;
      yPct?: number;
      text?: string;
      key?: string;
      direction?: string;
    };
    resolveResult: (result: { ok: boolean; message: string; os?: string }) => void;
    timer: NodeJS.Timeout;
  }

  interface BridgePairSession {
    pairId: string;
    pairCode: string;
    ownerSecret: string;
    agentToken: string;
    status: 'waiting' | 'paired';
    deviceName?: string;
    deviceOs?: string;
    createdAt: number;
    lastSeenAt: number;
    queuedCommands: QueuedRelayCommand[];
    inflightCommands: Map<string, QueuedRelayCommand>;
    pollWaiters: Array<(cmd: QueuedRelayCommand | null) => void>;
  }

  const bridgePairSessions = new Map<string, BridgePairSession>();
  const bridgeCodeToPairId = new Map<string, string>();

  const timingSafeTokenMatch = (provided: string, expected: string): boolean => {
    if (!provided || !expected) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return nodeCrypto.timingSafeEqual(a, b);
  };

  const cleanupExpiredBridgeSessions = () => {
    const now = Date.now();
    for (const [id, session] of bridgePairSessions.entries()) {
      const expiredWaiting = session.status === 'waiting' && now - session.createdAt > 15 * 60 * 1000;
      const expiredPaired = session.status === 'paired' && now - session.lastSeenAt > 24 * 60 * 60 * 1000;
      if (expiredWaiting || expiredPaired) {
        for (const waiter of session.pollWaiters) waiter(null);
        for (const cmd of session.queuedCommands) {
          clearTimeout(cmd.timer);
          cmd.resolveResult({ ok: false, message: 'Pairing session expired.' });
        }
        for (const cmd of session.inflightCommands.values()) {
          clearTimeout(cmd.timer);
          cmd.resolveResult({ ok: false, message: 'Pairing session expired.' });
        }
        bridgeCodeToPairId.delete(session.pairCode);
        bridgePairSessions.delete(id);
      }
    }
  };

  const sanitizeRelayCommand = (
    rawCmd: Record<string, unknown>,
    targetOs?: string
  ):
    | { ok: true; payload: QueuedRelayCommand['payload'] }
    | { ok: false; error: string } => {
    const action = String(rawCmd.action || '').trim();
    if (!ALLOWED_EXTERNAL_ACTIONS.has(action)) {
      return { ok: false, error: `Unsupported external app action "${action}".` };
    }
    return {
      ok: true,
      payload: {
        action,
        targetOs:
          typeof targetOs === 'string' && targetOs.trim()
            ? targetOs.trim().slice(0, 32)
            : undefined,
        appName:
          typeof rawCmd.appName === 'string'
            ? rawCmd.appName.trim().slice(0, 80)
            : undefined,
        xPct:
          typeof rawCmd.xPct === 'number' && Number.isFinite(rawCmd.xPct)
            ? Math.max(0, Math.min(100, rawCmd.xPct))
            : undefined,
        yPct:
          typeof rawCmd.yPct === 'number' && Number.isFinite(rawCmd.yPct)
            ? Math.max(0, Math.min(100, rawCmd.yPct))
            : undefined,
        text:
          typeof rawCmd.text === 'string' ? rawCmd.text.slice(0, 2000) : undefined,
        key:
          typeof rawCmd.key === 'string'
            ? rawCmd.key.trim().toUpperCase().slice(0, 32)
            : undefined,
        direction:
          rawCmd.direction === 'up' || rawCmd.direction === 'down'
            ? rawCmd.direction
            : undefined,
      },
    };
  };

  app.post('/api/bridge/pair/create', (_req, res) => {
    cleanupExpiredBridgeSessions();
    const pairId = nodeCrypto.randomUUID();
    let pairCode = String(nodeCrypto.randomInt(100000, 1000000));
    while (bridgeCodeToPairId.has(pairCode)) {
      pairCode = String(nodeCrypto.randomInt(100000, 1000000));
    }
    const ownerSecret = nodeCrypto.randomBytes(24).toString('hex');
    const agentToken = nodeCrypto.randomBytes(24).toString('hex');
    const now = Date.now();

    const session: BridgePairSession = {
      pairId,
      pairCode,
      ownerSecret,
      agentToken,
      status: 'waiting',
      createdAt: now,
      lastSeenAt: now,
      queuedCommands: [],
      inflightCommands: new Map(),
      pollWaiters: [],
    };
    bridgePairSessions.set(pairId, session);
    bridgeCodeToPairId.set(pairCode, pairId);

    res.json({
      ok: true,
      pairId,
      pairCode,
      ownerSecret,
      expiresInSec: 900,
    });
  });

  app.post('/api/bridge/pair/claim', (req, res) => {
    cleanupExpiredBridgeSessions();
    const body = (req.body || {}) as {
      pairCode?: string;
      deviceName?: string;
      deviceOs?: string;
    };
    const code = String(body.pairCode || '').replace(/\s+/g, '').trim();
    if (!code) {
      res.status(400).json({ ok: false, error: 'Pairing code is required.' });
      return;
    }

    const pairId = bridgeCodeToPairId.get(code);
    const session = pairId ? bridgePairSessions.get(pairId) : undefined;
    if (!session) {
      res.status(404).json({
        ok: false,
        error: 'Invalid or expired pairing code. Generate a fresh pair code in Jarvis Apps.',
      });
      return;
    }

    session.status = 'paired';
    session.deviceName =
      typeof body.deviceName === 'string' && body.deviceName.trim()
        ? body.deviceName.trim().slice(0, 64)
        : 'Paired Device';
    session.deviceOs =
      typeof body.deviceOs === 'string' && body.deviceOs.trim()
        ? body.deviceOs.trim().slice(0, 32)
        : 'device';
    session.lastSeenAt = Date.now();
    bridgeCodeToPairId.delete(code);

    res.json({
      ok: true,
      pairId: session.pairId,
      agentToken: session.agentToken,
      deviceName: session.deviceName,
      deviceOs: session.deviceOs,
      message: `Paired with Jarvis (${session.deviceName})`,
    });
  });

  app.post('/api/bridge/pair/status', (req, res) => {
    cleanupExpiredBridgeSessions();
    const body = (req.body || {}) as { pairId?: string; ownerSecret?: string };
    const session = body.pairId ? bridgePairSessions.get(String(body.pairId)) : undefined;
    if (!session || !timingSafeTokenMatch(String(body.ownerSecret || ''), session.ownerSecret)) {
      res.status(404).json({
        ok: false,
        online: false,
        error: 'Pairing session not found or expired. Pair device again.',
      });
      return;
    }

    const online =
      session.status === 'paired' &&
      (session.pollWaiters.length > 0 || Date.now() - session.lastSeenAt < 35_000);

    res.json({
      ok: true,
      status: session.status,
      online,
      deviceName: session.deviceName || null,
      deviceOs: session.deviceOs || null,
      lastSeenAt: session.lastSeenAt,
      message:
        session.status === 'waiting'
          ? 'Waiting for device to enter pair code...'
          : online
            ? `Paired & online: ${session.deviceName || 'Device'} (${session.deviceOs || 'agent'})`
            : `Paired to ${session.deviceName || 'Device'}, waiting for device heartbeat...`,
    });
  });

  app.post('/api/bridge/pair/unpair', (req, res) => {
    const body = (req.body || {}) as { pairId?: string; ownerSecret?: string };
    const session = body.pairId ? bridgePairSessions.get(String(body.pairId)) : undefined;
    if (!session || !timingSafeTokenMatch(String(body.ownerSecret || ''), session.ownerSecret)) {
      res.json({ ok: true, message: 'Device unpaired.' });
      return;
    }
    for (const waiter of session.pollWaiters) waiter(null);
    for (const cmd of session.queuedCommands) {
      clearTimeout(cmd.timer);
      cmd.resolveResult({ ok: false, message: 'Device was unpaired.' });
    }
    for (const cmd of session.inflightCommands.values()) {
      clearTimeout(cmd.timer);
      cmd.resolveResult({ ok: false, message: 'Device was unpaired.' });
    }
    bridgeCodeToPairId.delete(session.pairCode);
    bridgePairSessions.delete(session.pairId);
    res.json({ ok: true, message: 'Device unpaired cleanly.' });
  });

  app.get('/api/bridge/agent/next', (req, res) => {
    const pairId = String(req.headers['x-bridge-id'] || req.query.pairId || '').trim();
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = pairId ? bridgePairSessions.get(pairId) : undefined;
    if (!session || !timingSafeTokenMatch(token, session.agentToken)) {
      res.status(401).json({ ok: false, error: 'Unauthorized paired bridge token.' });
      return;
    }

    session.status = 'paired';
    session.lastSeenAt = Date.now();

    if (session.queuedCommands.length > 0) {
      const next = session.queuedCommands.shift()!;
      session.inflightCommands.set(next.id, next);
      res.json({ ok: true, command: { id: next.id, ...next.payload } });
      return;
    }

    let settled = false;
    const waiter = (cmd: QueuedRelayCommand | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(pollTimeout);
      const idx = session.pollWaiters.indexOf(waiter);
      if (idx >= 0) session.pollWaiters.splice(idx, 1);
      session.lastSeenAt = Date.now();
      if (cmd) {
        session.inflightCommands.set(cmd.id, cmd);
        res.json({ ok: true, command: { id: cmd.id, ...cmd.payload } });
      } else {
        res.json({ ok: true, command: null });
      }
    };

    const pollTimeout = setTimeout(() => {
      waiter(null);
    }, 20_000);

    req.on('close', () => {
      if (!settled) {
        settled = true;
        clearTimeout(pollTimeout);
        const idx = session.pollWaiters.indexOf(waiter);
        if (idx >= 0) session.pollWaiters.splice(idx, 1);
      }
    });

    session.pollWaiters.push(waiter);
  });

  app.post('/api/bridge/agent/result', (req, res) => {
    const pairId = String(req.headers['x-bridge-id'] || '').trim();
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = pairId ? bridgePairSessions.get(pairId) : undefined;
    if (!session || !timingSafeTokenMatch(token, session.agentToken)) {
      res.status(401).json({ ok: false, error: 'Unauthorized paired bridge token.' });
      return;
    }

    session.lastSeenAt = Date.now();
    const body = (req.body || {}) as {
      id?: string;
      ok?: boolean;
      message?: string;
      os?: string;
      error?: string;
    };
    const inflight = body.id ? session.inflightCommands.get(String(body.id)) : undefined;
    if (inflight) {
      session.inflightCommands.delete(inflight.id);
      clearTimeout(inflight.timer);
      inflight.resolveResult({
        ok: Boolean(body.ok),
        message: String(body.message || body.error || 'Command completed on paired device.'),
        os: typeof body.os === 'string' ? body.os : session.deviceOs,
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/bridge/relay/dispatch', async (req, res) => {
    cleanupExpiredBridgeSessions();
    const body = (req.body || {}) as {
      pairId?: string;
      ownerSecret?: string;
      targetOs?: string;
      command?: Record<string, unknown>;
    };

    const session = body.pairId ? bridgePairSessions.get(String(body.pairId)) : undefined;
    if (!session || !timingSafeTokenMatch(String(body.ownerSecret || ''), session.ownerSecret)) {
      res.status(401).json({
        ok: false,
        error: 'Pairing session invalid or expired. Pair your device again.',
      });
      return;
    }

    const online =
      session.status === 'paired' &&
      (session.pollWaiters.length > 0 || Date.now() - session.lastSeenAt < 35_000);
    if (!online) {
      res.status(503).json({
        ok: false,
        error: `Paired device "${session.deviceName || 'Agent'}" is offline. Keep jarvis-device-bridge.mjs running on the paired device.`,
      });
      return;
    }

    const rawCmd =
      body.command && typeof body.command === 'object'
        ? body.command
        : (body as unknown as Record<string, unknown>);
    const sanitized = sanitizeRelayCommand(rawCmd, body.targetOs);
    if (!sanitized.ok) {
      res.status(400).json({ ok: false, error: sanitized.error });
      return;
    }

    const cmdId = nodeCrypto.randomUUID();
    const result = await new Promise<{ ok: boolean; message: string; os?: string }>(
      (resolve) => {
        const timer = setTimeout(() => {
          const qIdx = session.queuedCommands.findIndex((c) => c.id === cmdId);
          if (qIdx >= 0) session.queuedCommands.splice(qIdx, 1);
          session.inflightCommands.delete(cmdId);
          resolve({
            ok: false,
            message: 'Timed out waiting for response from paired device.',
          });
        }, 12_000);

        const queued: QueuedRelayCommand = {
          id: cmdId,
          payload: sanitized.payload,
          resolveResult: resolve,
          timer,
        };

        const waiter = session.pollWaiters.shift();
        if (waiter) {
          waiter(queued);
        } else {
          session.queuedCommands.push(queued);
        }
      }
    );

    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.message });
      return;
    }
    res.json({
      ok: true,
      os: result.os || session.deviceOs,
      message: result.message,
    });
  });

  // Real-time Reverse Geocoding & Nearby Places (Google Maps Platform when key configured, OpenStreetMap free fallback)
  app.post('/api/location/reverse', async (req, res) => {
    try {
      const { lat, lng } = req.body as { lat?: number; lng?: number };
      if (
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        res.status(400).json({ error: 'Valid latitude and longitude are required.' });
        return;
      }

      const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
      const osmUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
      const gmpKey =
        process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';

      if (gmpKey) {
        try {
          const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
          url.searchParams.set('location.latitude', String(lat));
          url.searchParams.set('location.longitude', String(lng));
          url.searchParams.set('languageCode', 'en');
          const gmpResp = await fetch(url.toString(), {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': gmpKey,
              'X-Goog-FieldMask':
                'results.placeId,results.formattedAddress,results.addressComponents,plusCode',
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
          });
          if (gmpResp.ok) {
            const data = (await gmpResp.json()) as {
              results?: Array<{
                formattedAddress?: string;
                addressComponents?: Array<{
                  longText?: string;
                  types?: string[];
                }>;
              }>;
              plusCode?: { compoundCode?: string; globalCode?: string };
            };
            const first = data.results?.[0];
            if (first?.formattedAddress) {
              const pick = (...wanted: string[]) =>
                first.addressComponents?.find((c) =>
                  c.types?.some((t) => wanted.includes(t))
                )?.longText;
              const street = [pick('street_number'), pick('route')]
                .filter(Boolean)
                .join(' ');
              const area = pick(
                'sublocality_level_1',
                'sublocality',
                'neighborhood'
              );
              const city = pick('locality', 'administrative_area_level_2');
              const state = pick('administrative_area_level_1');
              const postalCode = pick('postal_code');
              const country = pick('country');
              const shortLabel =
                [area || street, city, state].filter(Boolean).join(', ') ||
                first.formattedAddress;
              res.json({
                lat,
                lng,
                formattedAddress: first.formattedAddress,
                shortLabel,
                street: street || undefined,
                area: area || undefined,
                city: city || undefined,
                state: state || undefined,
                postalCode: postalCode || undefined,
                country: country || undefined,
                plusCode:
                  data.plusCode?.compoundCode || data.plusCode?.globalCode || undefined,
                provider: 'google_maps',
                googleMapsUrl,
                osmUrl,
              });
              return;
            }
          }
        } catch (gmpErr) {
          console.warn('Google Maps v4 reverse geocode fallback:', gmpErr);
        }
      }

      // Free OpenStreetMap Nominatim reverse geocoding
      const nomUrl = new URL('https://nominatim.openstreetmap.org/reverse');
      nomUrl.searchParams.set('format', 'jsonv2');
      nomUrl.searchParams.set('lat', String(lat));
      nomUrl.searchParams.set('lon', String(lng));
      nomUrl.searchParams.set('addressdetails', '1');
      nomUrl.searchParams.set('zoom', '18');
      nomUrl.searchParams.set('accept-language', 'en');

      const nomResp = await fetch(nomUrl.toString(), {
        headers: {
          'User-Agent': 'JarvisPersonalAssistant/1.0',
          Accept: 'application/json',
        },
      });
      if (!nomResp.ok) {
        throw new Error(`Reverse geocoding status ${nomResp.status}`);
      }
      const nom = (await nomResp.json()) as {
        display_name?: string;
        name?: string;
        address?: Record<string, string>;
      };
      const addr = nom.address || {};
      const street = [addr.house_number, addr.road || addr.pedestrian || addr.residential]
        .filter(Boolean)
        .join(' ');
      const area =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.village ||
        addr.hamlet ||
        addr.town;
      const city =
        addr.city ||
        addr.town ||
        addr.state_district ||
        addr.county ||
        addr.village;
      const district = addr.state_district || addr.county;
      const state = addr.state;
      const postalCode = addr.postcode;
      const country = addr.country;
      const landmark =
        nom.name ||
        addr.amenity ||
        addr.building ||
        addr.shop ||
        addr.tourism ||
        undefined;
      const shortLabel =
        [area || street, city, state].filter(Boolean).join(', ') ||
        nom.display_name ||
        `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

      res.json({
        lat,
        lng,
        formattedAddress: nom.display_name || shortLabel,
        shortLabel,
        street: street || undefined,
        area: area || undefined,
        city: city || undefined,
        district: district || undefined,
        state: state || undefined,
        postalCode: postalCode || undefined,
        country: country || undefined,
        landmark: landmark && landmark !== area ? landmark : undefined,
        provider: 'openstreetmap',
        googleMapsUrl,
        osmUrl,
      });
    } catch (err) {
      console.error('Location reverse API error:', err);
      const { lat = 0, lng = 0 } = req.body as { lat?: number; lng?: number };
      res.json({
        lat,
        lng,
        formattedAddress: `GPS ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`,
        shortLabel: `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`,
        provider: 'gps_only',
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        osmUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`,
      });
    }
  });

  app.post('/api/location/nearby', async (req, res) => {
    try {
      const { lat, lng, category = 'hospital' } = req.body as {
        lat?: number;
        lng?: number;
        category?: string;
      };
      if (
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        res.status(400).json({ error: 'Valid coordinates are required.' });
        return;
      }

      const rawCat = String(category || 'hospital').trim().toLowerCase();
      const gmpKey =
        process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';

      const haversineMeters = (la1: number, ln1: number, la2: number, ln2: number) => {
        const R = 6371000;
        const toRad = (d: number) => (d * Math.PI) / 180;
        const dLat = toRad(la2 - la1);
        const dLng = toRad(ln2 - ln1);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(la1)) * Math.cos(toRad(la2)) * Math.sin(dLng / 2) ** 2;
        return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      };

      if (gmpKey) {
        try {
          const typeMap: Record<string, string> = {
            hospital: 'hospital',
            atm: 'atm',
            fuel: 'gas_station',
            petrol: 'gas_station',
            restaurant: 'restaurant',
            food: 'restaurant',
            pharmacy: 'pharmacy',
            medical: 'pharmacy',
            police: 'police',
            transit: 'transit_station',
            metro: 'subway_station',
            station: 'train_station',
          };
          const includedType = typeMap[rawCat] || 'point_of_interest';
          const placesResp = await fetch(
            'https://places.googleapis.com/v1/places:searchNearby',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': gmpKey,
                'X-Goog-FieldMask':
                  'places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri',
                'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
              },
              body: JSON.stringify({
                includedTypes: [includedType],
                maxResultCount: 6,
                locationRestriction: {
                  circle: {
                    center: { latitude: lat, longitude: lng },
                    radius: 3000,
                  },
                },
              }),
            }
          );
          if (placesResp.ok) {
            const pData = (await placesResp.json()) as {
              places?: Array<{
                id?: string;
                displayName?: { text?: string };
                formattedAddress?: string;
                location?: { latitude?: number; longitude?: number };
                googleMapsUri?: string;
              }>;
            };
            const places = (pData.places || [])
              .filter((p) => p.location?.latitude && p.location?.longitude)
              .map((p, idx) => {
                const pLat = p.location!.latitude!;
                const pLng = p.location!.longitude!;
                return {
                  id: p.id || `place_${idx}`,
                  name: p.displayName?.text || 'Nearby Place',
                  category: rawCat,
                  address: p.formattedAddress,
                  distanceMeters: haversineMeters(lat, lng, pLat, pLng),
                  lat: pLat,
                  lng: pLng,
                  googleMapsUrl:
                    p.googleMapsUri ||
                    `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
                };
              });
            if (places.length > 0) {
              res.json({ places });
              return;
            }
          }
        } catch (placesErr) {
          console.warn('Google Places nearby fallback:', placesErr);
        }
      }

      // Free OpenStreetMap Overpass API fallback
      const osmTagMap: Record<string, string> = {
        hospital: 'amenity=hospital',
        pharmacy: 'amenity=pharmacy',
        medical: 'amenity=pharmacy',
        atm: 'amenity=atm',
        bank: 'amenity=bank',
        fuel: 'amenity=fuel',
        petrol: 'amenity=fuel',
        restaurant: 'amenity=restaurant',
        food: 'amenity=restaurant',
        cafe: 'amenity=cafe',
        police: 'amenity=police',
        transit: 'railway=station',
        metro: 'station=subway',
        station: 'railway=station',
      };
      const tag = osmTagMap[rawCat] || 'amenity=hospital';
      const [k, v] = tag.split('=');
      const query = `[out:json][timeout:8];(node["${k}"="${v}"](around:3500,${lat},${lng});way["${k}"="${v}"](around:3500,${lat},${lng}););out center 8;`;
      const ovResp = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!ovResp.ok) {
        res.json({ places: [] });
        return;
      }
      const ovData = (await ovResp.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat?: number; lon?: number };
          tags?: Record<string, string>;
        }>;
      };
      const places = (ovData.elements || [])
        .map((el) => {
          const pLat = el.lat ?? el.center?.lat;
          const pLng = el.lon ?? el.center?.lon;
          if (typeof pLat !== 'number' || typeof pLng !== 'number') return null;
          const name =
            el.tags?.name || el.tags?.operator || `${rawCat.toUpperCase()} #${el.id}`;
          const addr = [el.tags?.['addr:street'], el.tags?.['addr:suburb'], el.tags?.['addr:city']]
            .filter(Boolean)
            .join(', ');
          return {
            id: `osm_${el.id}`,
            name,
            category: rawCat,
            address: addr || undefined,
            distanceMeters: haversineMeters(lat, lng, pLat, pLng),
            lat: pLat,
            lng: pLng,
            googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, 6);

      res.json({ places });
    } catch (err) {
      console.error('Nearby location API error:', err);
      res.json({ places: [] });
    }
  });

  // Jarvis Self-Heal: Backend Health Check & AI Root-Cause Advisor
  const ALLOWED_SELF_HEAL_ACTIONS = new Set([
    'repair_storage',
    'clear_stuck_streams',
    'fix_voicelock_mismatch',
    'reset_voice_session',
    'clear_google_token',
    'reset_permissions_defaults',
    'test_external_bridge',
  ]);

  app.get('/api/location/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 140) : '';
      if (!q) {
        res.json({ query: '', results: [] });
        return;
      }
      const userLat = Number(req.query.lat);
      const userLng = Number(req.query.lng);
      const hasUserCoords =
        Number.isFinite(userLat) &&
        Number.isFinite(userLng) &&
        Math.abs(userLat) <= 90 &&
        Math.abs(userLng) <= 180;

      const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        limit: '6',
        addressdetails: '1',
      });
      if (hasUserCoords) {
        params.set(
          'viewbox',
          `${(userLng - 0.5).toFixed(4)},${(userLat + 0.5).toFixed(4)},${(userLng + 0.5).toFixed(4)},${(userLat - 0.5).toFixed(4)}`
        );
      }

      const nomResp = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: {
            'User-Agent': 'JarvisPersonalAI/1.0 (free-map-search)',
            'Accept-Language': 'en,hi',
          },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!nomResp.ok) {
        res.status(502).json({ error: 'Place search service unavailable right now.' });
        return;
      }
      const raw = (await nomResp.json()) as Array<{
        place_id?: number;
        lat?: string;
        lon?: string;
        name?: string;
        display_name?: string;
        type?: string;
        category?: string;
      }>;

      const haversineMeters = (la1: number, ln1: number, la2: number, ln2: number) => {
        const R = 6371000;
        const toRad = (v: number) => (v * Math.PI) / 180;
        const dLat = toRad(la2 - la1);
        const dLng = toRad(ln2 - ln1);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(la1)) * Math.cos(toRad(la2)) * Math.sin(dLng / 2) ** 2;
        return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      };

      const results = (Array.isArray(raw) ? raw : [])
        .map((item, idx) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          const displayName = String(item.display_name || '').trim();
          const name =
            String(item.name || '').trim() ||
            displayName.split(',')[0]?.trim() ||
            q;
          return {
            id: `nom_${item.place_id || idx}`,
            name: name.slice(0, 90),
            displayName: displayName.slice(0, 220),
            lat,
            lng,
            type: String(item.type || item.category || 'place').replace(/_/g, ' '),
            distanceMeters: hasUserCoords
              ? haversineMeters(userLat, userLng, lat, lng)
              : undefined,
            googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      res.json({ query: q, results });
    } catch (err) {
      console.error('Location search error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/system/health', async (req, res) => {
    const shouldProbe = req.query.probe === '1' || req.query.probe === 'true';
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
    const googleClientConfigured = Boolean(
      process.env.VITE_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
    );
    const mem = process.memoryUsage();
    const baseSnapshot: {
      ok: boolean;
      checkedAt: number;
      geminiConfigured: boolean;
      nodeVersion: string;
      uptimeSec: number;
      memoryMb: number;
      wsLiveReady: boolean;
      googleClientConfigured: boolean;
      modelProbe?: {
        ok: boolean;
        model: string;
        latencyMs: number;
        detail: string;
      };
    } = {
      ok: geminiConfigured,
      checkedAt: Date.now(),
      geminiConfigured,
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(mem.rss / (1024 * 1024)),
      wsLiveReady: geminiConfigured,
      googleClientConfigured,
    };

    if (shouldProbe) {
      if (!geminiConfigured) {
        baseSnapshot.modelProbe = {
          ok: false,
          model: 'gemini-4-hydrogen',
          latencyMs: 0,
          detail: 'GEMINI_API_KEY is not configured in environment.',
        };
      } else {
        const started = Date.now();
        try {
          const ai = getAiClient();
          const probeRes = await generateContentWithFallback(ai, {
            model: 'gemini-3.1-flash-lite',
            contents: 'Reply with OK.',
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              maxOutputTokens: 8,
            },
          });
          const reply = (probeRes.text || '').trim();
          baseSnapshot.modelProbe = {
            ok: true,
            model: 'gemini-3.1-flash-lite',
            latencyMs: Date.now() - started,
            detail: reply ? `Model responded ("${reply.slice(0, 20)}")` : 'Model responded cleanly.',
          };
        } catch (err) {
          baseSnapshot.ok = false;
          baseSnapshot.modelProbe = {
            ok: false,
            model: 'gemini-3.1-flash-lite',
            latencyMs: Date.now() - started,
            detail: formatErrorMessage(err),
          };
        }
      }
    }

    res.json(baseSnapshot);
  });

  app.post('/api/system/self-heal', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        symptom?: string;
        languageMode?: string;
        incidents?: Array<{
          source?: string;
          message?: string;
          detail?: string;
          resolved?: boolean;
        }>;
        checks?: Array<{
          id?: string;
          category?: string;
          status?: string;
          detail?: string;
          actionId?: string;
        }>;
        serverHealth?: {
          ok?: boolean;
          geminiConfigured?: boolean;
          wsLiveReady?: boolean;
          error?: string;
        };
      };

      const safeSymptom = String(body.symptom || '').slice(0, 300);
      const safeIncidents = Array.isArray(body.incidents) ? body.incidents.slice(0, 10) : [];
      const safeChecks = Array.isArray(body.checks) ? body.checks.slice(0, 12) : [];
      const lang = String(body.languageMode || 'auto');

      // Deterministic fallback if GEMINI_API_KEY is absent
      if (!process.env.GEMINI_API_KEY) {
        const autoIds = safeChecks
          .map((c) => c.actionId)
          .filter((id): id is string => typeof id === 'string' && ALLOWED_SELF_HEAL_ACTIONS.has(id));
        res.json({
          diagnosis: 'Server GEMINI_API_KEY is missing, so AI cloud diagnosis is offline, but local self-repair actions are available.',
          rootCause: 'Environment secret GEMINI_API_KEY not configured.',
          recommendedActions: Array.from(new Set(autoIds)),
          userSteps: [
            'Run local Auto-Repair to clear stuck streams and repair storage slices.',
            'Add GEMINI_API_KEY in Settings > Secrets to restore cloud AI & Live Voice.',
          ],
        });
        return;
      }

      const ai = getAiClient();
      const prompt = [
        'You are the Jarvis Self-Heal Diagnostic Engine.',
        `Respond in user language preference: ${lang === 'hindi' ? 'Hindi' : lang === 'hinglish' ? 'Hinglish' : lang === 'english' ? 'English' : 'clear Hinglish/English matching symptom language'}.`,
        safeSymptom ? `Reported symptom: ${safeSymptom}` : '',
        `Client Diagnostic Checks: ${JSON.stringify(safeChecks)}`,
        `Recent Incidents: ${JSON.stringify(safeIncidents)}`,
        `Server Health: ${JSON.stringify(body.serverHealth || {})}`,
        'Allowed safe repair action IDs: repair_storage, clear_stuck_streams, fix_voicelock_mismatch, reset_voice_session, clear_google_token, reset_permissions_defaults, test_external_bridge.',
        'Analyze root cause strictly from the real checks/incidents above (never invent errors that are not present) and recommend only relevant allowed action IDs plus 2-3 clear user steps.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateContentWithFallback(ai, {
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: { type: Type.STRING },
              rootCause: { type: Type.STRING },
              recommendedActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              userSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['diagnosis', 'rootCause', 'recommendedActions', 'userSteps'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        diagnosis?: string;
        rootCause?: string;
        recommendedActions?: string[];
        userSteps?: string[];
      };

      const filteredActions = Array.isArray(parsed.recommendedActions)
        ? Array.from(
            new Set(
              parsed.recommendedActions.filter((a) => ALLOWED_SELF_HEAL_ACTIONS.has(a))
            )
          )
        : [];

      res.json({
        diagnosis: parsed.diagnosis || 'Diagnostics completed cleanly.',
        rootCause: parsed.rootCause || 'No critical fault identified.',
        recommendedActions: filteredActions,
        userSteps: Array.isArray(parsed.userSteps) ? parsed.userSteps.slice(0, 4) : [],
      });
    } catch (err) {
      console.error('Self-heal advisor error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/vision/analyze', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        mode = 'detect',
        prompt = '',
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: string;
        prompt?: string;
      };

      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedMimes.includes(mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, or WebP.' });
        return;
      }

      if (typeof imageBase64 !== 'string' || imageBase64.length < 32 || imageBase64.length > 10_500_000) {
        res.status(400).json({ error: 'Invalid or oversized image payload.' });
        return;
      }

      const safeMode =
        mode === 'detect' ||
        mode === 'ocr' ||
        mode === 'describe' ||
        mode === 'security' ||
        mode === 'troubleshoot'
          ? mode
          : 'detect';
      const safePrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 1000) : '';

      const modeInstructions: Record<
        'detect' | 'ocr' | 'describe' | 'security' | 'troubleshoot',
        string
      > = {
        detect:
          'Perform multi-object neural detection and spatial localization. Identify key objects, people, electronics, tools, text panels, or hazards with accurate [ymin, xmin, ymax, xmax] bounding boxes normalized to 0..1000.',
        ocr:
          'Extract every readable piece of text, serial number, label, document paragraph, sign, or printed code accurately into extractedText, and box major text regions.',
        describe:
          'Provide a clear, practical scene analysis summarizing objects, environment, spatial layout, lighting, and context.',
        security:
          'Inspect the visual scene for security, access control, hazards, open doors/lights, unidentified persons, or physical safety concerns.',
        troubleshoot:
          'Live Troubleshooting Camera Guru mode: Identify the bike/car dashboard warning light, electrical MCB/wiring issue, appliance error code, or laptop/PC error shown. Explain in clear Hinglish inside sceneSummary what went wrong & likely cause. Put numbered safety warnings and step-by-step fix steps inside suggestedAction. Box key fault parts/icons in detectedObjects.',
      };

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: [
                `Vision Mode: ${safeMode.toUpperCase()}`,
                modeInstructions[safeMode],
                safePrompt ? `User Question / Focus: ${safePrompt}` : '',
                'Return strictly structured JSON matching the schema. Coordinates in box2d must be integers in [0, 1000] ordered [ymin, xmin, ymax, xmax]. Confidence must be between 0 and 1.',
              ]
                .filter(Boolean)
                .join('\n'),
            },
          ],
        },
        config: {
          thinkingConfig: {
            thinkingLevel:
              safeMode === 'detect' || safeMode === 'ocr'
                ? ThinkingLevel.LOW
                : ThinkingLevel.HIGH,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneSummary: { type: Type.STRING },
              detectedObjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    category: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    box2d: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                    },
                  },
                  required: ['label', 'category', 'confidence', 'box2d'],
                },
              },
              extractedText: { type: Type.STRING },
              suggestedAction: { type: Type.STRING },
            },
            required: ['sceneSummary', 'detectedObjects', 'extractedText', 'suggestedAction'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        sceneSummary?: string;
        detectedObjects?: Array<{
          label?: string;
          category?: string;
          confidence?: number;
          box2d?: number[];
        }>;
        extractedText?: string;
        suggestedAction?: string;
      };

      const cleanedObjects = Array.isArray(parsed.detectedObjects)
        ? parsed.detectedObjects
            .filter((o) => o && typeof o.label === 'string' && Array.isArray(o.box2d) && o.box2d.length === 4)
            .slice(0, 20)
            .map((o) => {
              const rawBox = o.box2d as number[];
              const ymin = Math.max(0, Math.min(1000, Math.round(rawBox[0] || 0)));
              const xmin = Math.max(0, Math.min(1000, Math.round(rawBox[1] || 0)));
              const ymax = Math.max(ymin + 1, Math.min(1000, Math.round(rawBox[2] || 0)));
              const xmax = Math.max(xmin + 1, Math.min(1000, Math.round(rawBox[3] || 0)));
              const conf = typeof o.confidence === 'number' ? Math.max(0, Math.min(1, o.confidence)) : 0.75;
              return {
                label: String(o.label).slice(0, 60),
                category: String(o.category || 'object').slice(0, 40),
                confidence: conf,
                box2d: [ymin, xmin, ymax, xmax] as [number, number, number, number],
              };
            })
        : [];

      res.json({
        sceneSummary: String(parsed.sceneSummary || 'Analysis completed.').slice(0, 2000),
        detectedObjects: cleanedObjects,
        extractedText: String(parsed.extractedText || '').slice(0, 6000),
        suggestedAction: String(parsed.suggestedAction || '').slice(0, 500),
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (err) {
      console.error('Vision API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/image/svg', async (req, res) => {
    try {
      const { prompt, title, aspectRatio, style } = (req.body || {}) as {
        prompt?: string;
        title?: string;
        aspectRatio?: string;
        style?: string;
      };
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required to generate SVG/PNG artwork.' });
        return;
      }
      const ai = getAiClient();
      const result = await generateSvgArtwork(ai, {
        prompt,
        title,
        aspectRatio,
        style,
      });
      res.json(result);
    } catch (err) {
      console.error('SVG image API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/photos/search', async (req, res) => {
    try {
      const { query, limit = 4 } = (req.body || {}) as {
        query?: string;
        limit?: number;
      };
      if (typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Search query is required to fetch photos.' });
        return;
      }
      const { photos, resolvedQuery } = await searchVerifiedPhotosWithMeta(
        query,
        limit
      );
      res.json({ query: query.trim(), resolvedQuery, photos });
    } catch (err) {
      console.error('Photo search API error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/music/search', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
      const rawLimit = Number(req.query.limit) || 16;
      const query = rawQuery.trim() || 'Arijit Singh Bollywood Hits';
      const tracks = await searchMusicTracks(query, rawLimit);
      res.json({ query, tracks });
    } catch (err) {
      console.error('Music search GET error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/music/search', async (req, res) => {
    try {
      const { query, limit = 16 } = (req.body || {}) as {
        query?: string;
        limit?: number;
      };
      const cleanQuery =
        typeof query === 'string' && query.trim()
          ? query.trim()
          : 'Arijit Singh Bollywood Hits';
      const tracks = await searchMusicTracks(cleanQuery, limit);
      res.json({ query: cleanQuery, tracks });
    } catch (err) {
      console.error('Music search POST error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/music/youtube', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
      const query = rawQuery.trim();
      if (!query) {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }
      const videoId = await resolveYoutubeVideoId(query);
      res.json({
        query,
        videoId,
        embedUrl: videoId
          ? `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`
          : null,
        watchUrl: videoId
          ? `https://www.youtube.com/watch?v=${videoId}`
          : `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      });
    } catch (err) {
      console.error('YouTube resolve error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/video/search', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
      const rawLimit = Number(req.query.limit) || 16;
      const query = rawQuery.trim() || 'Trending India Hindi Video';
      const videos = await searchYoutubeVideos(query, rawLimit);
      res.json({ query, videos });
    } catch (err) {
      console.error('Video search GET error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/video/search', async (req, res) => {
    try {
      const { query, limit = 16 } = (req.body || {}) as {
        query?: string;
        limit?: number;
      };
      const cleanQuery =
        typeof query === 'string' && query.trim()
          ? query.trim()
          : 'Trending India Hindi Video';
      const videos = await searchYoutubeVideos(cleanQuery, limit);
      res.json({ query: cleanQuery, videos });
    } catch (err) {
      console.error('Video search POST error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  });

  app.get('/api/photos/image', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        res.status(400).send('Invalid image URL.');
        return;
      }
      if (
        parsed.protocol !== 'https:' ||
        !isAllowedWikimediaHost(parsed.hostname)
      ) {
        res.status(403).send('Disallowed image host.');
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream image unavailable.');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(415).send('Upstream response is not an image.');
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      console.error('Photo proxy error:', err);
      res.status(502).send('Failed to load photo.');
    }
  });

  // ---------------------------------------------------------------------------
  // Live Weather, News/Cricket Briefing, Document Q&A & Live Translator APIs
  // ---------------------------------------------------------------------------

  const ALLOWED_BRIEFING_TOPICS = new Set([
    'india',
    'cricket',
    'sports',
    'tech',
    'business',
    'world',
  ]);

  const ALLOWED_DOC_MIMES = new Set([
    'application/pdf',
    'text/plain',
    'text/csv',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]);

  function decodeXmlEntities(raw: string): string {
    return raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/gi, "'")
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function weatherCodeLabel(code: number): string {
    if (code === 0) return 'Clear Sky';
    if (code === 1 || code === 2) return 'Partly Cloudy';
    if (code === 3) return 'Cloudy';
    if (code === 45 || code === 48) return 'Foggy';
    if (code >= 51 && code <= 57) return 'Light Drizzle';
    if (code >= 61 && code <= 67) return 'Rain';
    if (code >= 71 && code <= 77) return 'Snow';
    if (code >= 80 && code <= 82) return 'Rain Showers';
    if (code >= 95) return 'Thunderstorm';
    return 'Clear';
  }

  async function fetchOpenMeteoWeather(params: {
    city?: string;
    lat?: number;
    lng?: number;
  }) {
    let lat = typeof params.lat === 'number' && Number.isFinite(params.lat) ? params.lat : NaN;
    let lng = typeof params.lng === 'number' && Number.isFinite(params.lng) ? params.lng : NaN;
    let cityLabel = (params.city || '').trim() || 'Delhi';

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
      geoUrl.searchParams.set('name', cityLabel);
      geoUrl.searchParams.set('count', '1');
      geoUrl.searchParams.set('language', 'en');
      geoUrl.searchParams.set('format', 'json');
      const geoRes = await fetch(geoUrl.toString(), {
        signal: AbortSignal.timeout(7000),
      });
      if (!geoRes.ok) {
        throw new Error('Geocoding service unavailable.');
      }
      const geoData = (await geoRes.json()) as {
        results?: Array<{
          latitude: number;
          longitude: number;
          name: string;
          admin1?: string;
          country?: string;
        }>;
      };
      const first = geoData.results?.[0];
      if (!first) {
        throw new Error(`City "${cityLabel}" not found.`);
      }
      lat = first.latitude;
      lng = first.longitude;
      cityLabel = [first.name, first.admin1].filter(Boolean).join(', ');
    }

    const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
    weatherUrl.searchParams.set('latitude', String(lat));
    weatherUrl.searchParams.set('longitude', String(lng));
    weatherUrl.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m'
    );
    weatherUrl.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    );
    weatherUrl.searchParams.set('forecast_days', '5');
    weatherUrl.searchParams.set('timezone', 'auto');

    const res = await fetch(weatherUrl.toString(), {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      throw new Error('Weather feed unavailable.');
    }
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const current = data.current || {};
    const times = data.daily?.time || [];
    const forecast = times.slice(0, 5).map((date, idx) => ({
      date,
      minC: Math.round(data.daily?.temperature_2m_min?.[idx] ?? 0),
      maxC: Math.round(data.daily?.temperature_2m_max?.[idx] ?? 0),
      condition: weatherCodeLabel(Number(data.daily?.weather_code?.[idx] ?? 0)),
      rainChance: Math.round(data.daily?.precipitation_probability_max?.[idx] ?? 0),
    }));

    return {
      city: cityLabel,
      tempC: Math.round(current.temperature_2m ?? 0),
      feelsLikeC: Math.round(current.apparent_temperature ?? current.temperature_2m ?? 0),
      humidityPct: Math.round(current.relative_humidity_2m ?? 0),
      windKmh: Math.round(current.wind_speed_10m ?? 0),
      condition: weatherCodeLabel(Number(current.weather_code ?? 0)),
      weatherCode: Number(current.weather_code ?? 0),
      updatedAt: Date.now(),
      forecast,
    };
  }

  async function fetchGoogleNewsRss(topic: string) {
    const safeTopic = ALLOWED_BRIEFING_TOPICS.has(topic.toLowerCase())
      ? topic.toLowerCase()
      : 'india';

    let rssUrl = 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en';
    if (safeTopic === 'cricket') {
      rssUrl =
        'https://news.google.com/rss/search?q=cricket+India+score+match&hl=en-IN&gl=IN&ceid=IN:en';
    } else if (safeTopic === 'sports') {
      rssUrl =
        'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-IN&gl=IN&ceid=IN:en';
    } else if (safeTopic === 'tech') {
      rssUrl =
        'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en';
    } else if (safeTopic === 'business') {
      rssUrl =
        'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en';
    } else if (safeTopic === 'world') {
      rssUrl =
        'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en';
    }

    const parsedUrl = new URL(rssUrl);
    if (parsedUrl.hostname !== 'news.google.com') {
      throw new Error('Disallowed news host.');
    }

    const res = await fetch(parsedUrl.toString(), {
      headers: { 'User-Agent': 'JarvisPersonalAI/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      throw new Error('News feed unavailable.');
    }
    const xml = await res.text();
    const items: Array<{
      title: string;
      source: string;
      link: string;
      pubDate: string;
    }> = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
      const block = match[1];
      const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(block);
      const linkMatch = /<link>([\s\S]*?)<\/link>/.exec(block);
      const pubMatch = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block);
      const sourceMatch = /<source[^>]*>([\s\S]*?)<\/source>/.exec(block);

      const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
      let safeLink = '';
      try {
        const u = new URL(rawLink);
        if (u.protocol === 'https:') {
          safeLink = u.toString();
        }
      } catch {
        safeLink = '';
      }
      if (!title) continue;
      items.push({
        title,
        source: sourceMatch ? decodeXmlEntities(sourceMatch[1]) : 'Google News',
        link: safeLink,
        pubDate: pubMatch ? decodeXmlEntities(pubMatch[1]) : '',
      });
    }
    return items;
  }

  async function buildBriefingData(opts: {
    city?: string;
    topic?: string;
    lat?: number;
    lng?: number;
    includeSummary?: boolean;
  }) {
    const topic = ALLOWED_BRIEFING_TOPICS.has((opts.topic || '').toLowerCase())
      ? (opts.topic || '').toLowerCase()
      : 'india';

    const [weatherRes, newsRes] = await Promise.allSettled([
      fetchOpenMeteoWeather({ city: opts.city, lat: opts.lat, lng: opts.lng }),
      fetchGoogleNewsRss(topic),
    ]);

    const weather = weatherRes.status === 'fulfilled' ? weatherRes.value : null;
    const headlines = newsRes.status === 'fulfilled' ? newsRes.value : [];

    let summary = '';
    if (opts.includeSummary !== false) {
      try {
        const ai = getAiClient();
        const promptLines = [
          'Give a crisp 3-4 line spoken morning briefing in natural Hinglish (easy Hindi + English).',
          weather
            ? `Weather in ${weather.city}: ${weather.tempC}°C, feels like ${weather.feelsLikeC}°C, ${weather.condition}, humidity ${weather.humidityPct}%.`
            : 'Weather unavailable.',
          `Topic: ${topic}. Headlines:`,
          ...headlines.slice(0, 5).map((h, i) => `${i + 1}. ${h.title}`),
        ].join('\n');
        const aiRes = await generateContentWithFallback(ai, {
          model: 'gemini-3.1-flash-lite',
          contents: [{ role: 'user', parts: [{ text: promptLines }] }],
        });
        summary = (aiRes.text || '').trim();
      } catch {
        summary = weather
          ? `${weather.city} mein abhi ${weather.tempC}°C (${weather.condition}) hai. Top ${topic} headlines niche di gayi hain.`
          : `Top ${topic} news headlines taiyaar hain.`;
      }
    }

    return {
      topic,
      weather,
      headlines,
      summary,
      updatedAt: Date.now(),
    };
  }

  async function translateTextWithGemini(
    text: string,
    sourceLang: string,
    targetLang: string
  ): Promise<{
    translation: string;
    transliteration: string;
    detectedLanguage: string;
  }> {
    const cleanText = text.trim().slice(0, 4000);
    if (!cleanText) {
      throw new Error('Text is required.');
    }
    const ai = getAiClient();
    const prompt = [
      `Translate the following text from ${sourceLang || 'Auto'} to ${targetLang || 'English'}.`,
      'Return ONLY valid JSON with keys: "translation" (string), "transliteration" (romanized pronunciation if target script is non-Latin, else empty string), "detectedLanguage" (string).',
      'Text:',
      cleanText,
    ].join('\n');

    const aiRes = await generateContentWithFallback(ai, {
      model: 'gemini-3.1-flash-lite',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { responseMimeType: 'application/json' },
    });

    const raw = (aiRes.text || '').trim();
    try {
      const parsed = JSON.parse(raw) as {
        translation?: string;
        transliteration?: string;
        detectedLanguage?: string;
      };
      return {
        translation: String(parsed.translation || raw).trim(),
        transliteration: String(parsed.transliteration || '').trim(),
        detectedLanguage: String(parsed.detectedLanguage || sourceLang || 'Auto').trim(),
      };
    } catch {
      return {
        translation: raw,
        transliteration: '',
        detectedLanguage: sourceLang || 'Auto',
      };
    }
  }

  app.get('/api/weather', async (req, res) => {
    try {
      const city = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';
      const lat = typeof req.query.lat === 'string' ? Number(req.query.lat) : undefined;
      const lng = typeof req.query.lng === 'string' ? Number(req.query.lng) : undefined;
      const data = await fetchOpenMeteoWeather({
        city: city || undefined,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
      });
      res.json(data);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to fetch weather.',
      });
    }
  });

  app.get('/api/briefing', async (req, res) => {
    try {
      const city = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';
      const topic = typeof req.query.topic === 'string' ? req.query.topic.trim().slice(0, 30) : 'india';
      const lat = typeof req.query.lat === 'string' ? Number(req.query.lat) : undefined;
      const lng = typeof req.query.lng === 'string' ? Number(req.query.lng) : undefined;
      const data = await buildBriefingData({
        city: city || 'Delhi',
        topic,
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        includeSummary: req.query.summary !== '0',
      });
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to build briefing.',
      });
    }
  });

  app.get('/api/namaz', async (req, res) => {
    try {
      const city = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';
      const country = typeof req.query.country === 'string' ? req.query.country.trim().slice(0, 60) : 'India';
      const lat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
      const lng = typeof req.query.lng === 'string' ? Number(req.query.lng) : NaN;
      const school = req.query.school === '0' ? '0' : '1'; // 1 = Hanafi (default in India), 0 = Shafi

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const useCoords = Number.isFinite(lat) && Number.isFinite(lng);
        const url = useCoords
          ? `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}&method=1&school=${school}`
          : `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city || 'Delhi')}&country=${encodeURIComponent(country)}&method=1&school=${school}`;

        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!resp.ok) {
          throw new Error(`Prayer API returned ${resp.status}`);
        }
        const json = (await resp.json()) as {
          code?: number;
          data?: {
            timings?: Record<string, string>;
            date?: {
              readable?: string;
              hijri?: {
                date?: string;
                day?: string;
                month?: { en?: string };
                year?: string;
              };
            };
            meta?: { timezone?: string; method?: { name?: string } };
          };
        };
        const rawTimings = json.data?.timings || {};
        const cleanTime = (v?: string) => String(v || '').split(' ')[0].trim();
        res.json({
          ok: true,
          city: useCoords ? city || 'Current GPS Location' : city || 'Delhi',
          timezone: json.data?.meta?.timezone || 'Asia/Kolkata',
          method: json.data?.meta?.method?.name || 'University of Islamic Sciences, Karachi',
          school: school === '1' ? 'Hanafi' : 'Shafi',
          readableDate: json.data?.date?.readable || '',
          hijriDate: json.data?.date?.hijri
            ? `${json.data.date.hijri.day || ''} ${json.data.date.hijri.month?.en || ''} ${json.data.date.hijri.year || ''}`.trim()
            : '',
          timings: {
            Fajr: cleanTime(rawTimings.Fajr),
            Sunrise: cleanTime(rawTimings.Sunrise),
            Dhuhr: cleanTime(rawTimings.Dhuhr),
            Asr: cleanTime(rawTimings.Asr),
            Maghrib: cleanTime(rawTimings.Maghrib),
            Isha: cleanTime(rawTimings.Isha),
          },
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch Namaz timings right now.',
      });
    }
  });

  app.get('/api/news', async (req, res) => {
    const topic = String(req.query.topic || 'india').toLowerCase();
    const feedMap: Record<string, string> = {
      india: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
      hindi: 'https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi',
      tech: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en',
      cricket: 'https://news.google.com/rss/search?q=cricket+india&hl=en-IN&gl=IN&ceid=IN:en',
      business: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en',
      world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en',
    };
    const rssUrl = feedMap[topic] || feedMap.india;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const decodeXml = (s: string) =>
      s
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();

    try {
      const r = await fetch(rssUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!r.ok) throw new Error(`News feed HTTP ${r.status}`);
      const xml = await r.text();
      const items: Array<{ title: string; link: string; pubDate: string; source: string }> = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      let match: RegExpExecArray | null;
      while ((match = itemRegex.exec(xml)) !== null && items.length < 6) {
        const block = match[1];
        const titleRaw = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
        const linkRaw = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
        const pubRaw = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
        const srcRaw = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';
        const cleanTitle = decodeXml(titleRaw).replace(/\s+-\s+[^-]+$/, '').trim();
        const link = decodeXml(linkRaw);
        if (cleanTitle && link) {
          items.push({
            title: cleanTitle,
            link,
            pubDate: decodeXml(pubRaw),
            source: decodeXml(srcRaw) || 'News',
          });
        }
      }
      res.json({ ok: true, topic, items, updatedAt: Date.now() });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load live news right now.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post('/api/smart/analyze', async (req, res) => {
    try {
      const {
        mode,
        text = '',
        extra = '',
        targetLang = 'English',
        imageBase64,
        mimeType = 'image/jpeg',
      } = req.body as {
        mode: 'food' | 'outfit' | 'price' | 'shayari' | 'translate' | 'gift' | 'decision';
        text?: string;
        extra?: string;
        targetLang?: string;
        imageBase64?: string;
        mimeType?: string;
      };

      const safeText = String(text || '').trim().slice(0, 1800);
      const safeExtra = String(extra || '').trim().slice(0, 500);

      let prompt = '';
      if (mode === 'food') {
        prompt = `You are a practical Indian nutrition coach. Analyze the food plate${safeText ? ` ("${safeText}")` : ''}${imageBase64 ? ' in the attached photo' : ''}. Reply concisely in Hinglish with:\n1. Items identified\n2. Estimated Calories (kcal)\n3. Rough Protein / Carbs / Fat\n4. Oil/Sugar check\n5. One quick healthy tip.`;
      } else if (mode === 'outfit') {
        prompt = `You are a sharp Indian men's/unisex fashion stylist. Event/occasion: "${safeExtra || 'Casual outing'}". Details: "${safeText || 'suggest a complete look'}"${imageBase64 ? ' (see attached clothing photo)' : ''}. Reply concisely in Hinglish with best color combo, outfit pieces, footwear, watch/accessory, and 1 grooming tip.`;
      } else if (mode === 'price') {
        prompt = `You are a smart Indian market shopping guide. Item: "${safeText || 'item in attached photo'}". Seller quote/context: "${safeExtra || 'none'}". Reply concisely in Hinglish with:\n1. Typical India market fair price range (₹)\n2. Online vs local difference\n3. Bargaining target price & 2 smart tips to check quality/fake.`;
      } else if (mode === 'shayari') {
        prompt = `Write fresh, original, emotional Hinglish content for mood "${safeExtra || 'Attitude'}"${safeText ? ` about "${safeText}"` : ''}. Output cleanly with these 3 sections:\n**Shayari:** (4 crisp lines)\n**Instagram Caption:** (1 catchy line + 2 hashtags)\n**WhatsApp Status:** (1 punchy short line)`;
      } else if (mode === 'translate') {
        prompt = `Translate the following text naturally and accurately into ${targetLang}. Return ONLY the translated text without quotes, notes, or explanation:\n\n${safeText}`;
      } else if (mode === 'gift') {
        prompt = `Suggest a warm, short Hinglish birthday/anniversary wish AND 4 practical gift ideas in India for "${safeText || 'a close friend'}" (Relation: ${safeExtra || 'Friend / Family'}). Keep it crisp and ready to copy.`;
      } else if (mode === 'decision') {
        prompt = `Help decide between these options: ${safeText}. Reply concisely in Hinglish with quick Pros, Cons, and one clear Smart Recommendation.`;
      } else {
        res.status(400).json({ ok: false, error: 'Unsupported smart mode.' });
        return;
      }

      const parts: Array<Record<string, unknown>> = [{ text: prompt }];
      if (imageBase64 && typeof imageBase64 === 'string') {
        const cleaned = imageBase64.includes(',')
          ? imageBase64.split(',').pop() || ''
          : imageBase64;
        if (cleaned) {
          parts.push({
            inlineData: {
              mimeType: String(mimeType || 'image/jpeg'),
              data: cleaned,
            },
          });
        }
      }

      const response = await generateContentWithFallback(getAiClient(), {
        model: 'gemini-helium',
        contents: [{ role: 'user', parts }],
      });

      const out = (response.text || '').trim();
      if (!out) {
        throw new Error('Empty AI response.');
      }
      res.json({ ok: true, result: out });
    } catch (err) {
      const msg = isTransientGeminiError(err)
        ? 'AI thoda busy hai — 2 second baad dobara try karein.'
        : err instanceof Error
          ? err.message
          : 'Smart analysis failed.';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  async function fetchFreeAiPhotoDataUrl(promptText: string, width: number, height: number): Promise<string | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14_000);
    try {
      const seed = Math.floor(Math.random() * 999999);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptText)}?width=${width}&height=${height}&nologo=true&seed=${seed}`;
      const r = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!r.ok) return null;
      const contentType = r.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.byteLength < 1500) return null;
      return `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  app.post('/api/studio/photo', async (req, res) => {
    try {
      const {
        prompt,
        aspectRatio = '1:1',
        style = 'Realistic',
      } = (req.body || {}) as {
        prompt?: string;
        aspectRatio?: '1:1' | '16:9' | '9:16';
        style?: string;
      };
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ ok: false, error: 'Photo prompt likhein.' });
        return;
      }
      const dims =
        aspectRatio === '16:9'
          ? { w: 1024, h: 576 }
          : aspectRatio === '9:16'
            ? { w: 576, h: 1024 }
            : { w: 768, h: 768 };

      // Enhance non-English prompt cleanly using free gemini-helium
      let enhancedPrompt = `${prompt.trim()}, ${style} photography, ultra detailed, high quality, sharp focus`;
      try {
        const enh = await generateContentWithFallback(getAiClient(), {
          model: 'gemini-helium',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Rewrite this photo idea into ONE crisp English AI image prompt (max 32 words, no quotes, style: ${style}): ${prompt.trim()}`,
                },
              ],
            },
          ],
        });
        if (enh.text?.trim()) enhancedPrompt = enh.text.trim().slice(0, 260);
      } catch {
        // Keep original enhanced prompt
      }

      const dataUrl = await fetchFreeAiPhotoDataUrl(enhancedPrompt, dims.w, dims.h);
      if (dataUrl) {
        res.json({
          ok: true,
          kind: 'raster',
          imageDataUrl: dataUrl,
          promptUsed: enhancedPrompt,
          width: dims.w,
          height: dims.h,
        });
        return;
      }

      // Reliable fallback: free Gemini vector artwork (frontend converts to HD PNG)
      const svgArt = await generateSvgArtwork(getAiClient(), {
        prompt: prompt.trim(),
        aspectRatio,
        style,
      });
      res.json({
        ok: true,
        kind: 'svg',
        svgCode: svgArt.svg,
        title: svgArt.title || prompt.trim(),
        promptUsed: enhancedPrompt,
        width: dims.w,
        height: dims.h,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Photo generation failed.',
      });
    }
  });

  app.post('/api/studio/video-script', async (req, res) => {
    try {
      const {
        topic,
        format = '9:16',
        style = 'Cinematic',
      } = (req.body || {}) as {
        topic?: string;
        format?: '9:16' | '16:9';
        style?: string;
      };
      if (typeof topic !== 'string' || !topic.trim()) {
        res.status(400).json({ ok: false, error: 'Video ka topic likhein.' });
        return;
      }

      const scriptResp = await generateContentWithFallback(getAiClient(), {
        model: 'gemini-helium',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Create a 4-scene short video storyboard for topic: "${topic.trim()}" (Style: ${style}).
Return ONLY valid JSON with no markdown fences:
{
  "title": "short catchy title",
  "scenes": [
    {
      "heading": "2-4 word scene title",
      "caption": "1 short Hinglish voiceover/subtitle line (max 14 words)",
      "imagePrompt": "vivid English visual prompt for AI image (max 22 words)",
      "accent": "#38BDF8",
      "bgTop": "#0B1220",
      "bgBottom": "#1E293B"
    }
  ]
}`,
              },
            ],
          },
        ],
      });

      const rawJson = (scriptResp.text || '')
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/i, '')
        .trim();

      let parsed: {
        title?: string;
        scenes?: Array<{
          heading?: string;
          caption?: string;
          imagePrompt?: string;
          accent?: string;
          bgTop?: string;
          bgBottom?: string;
        }>;
      } = {};
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        parsed = {
          title: topic.trim().slice(0, 40),
          scenes: [
            { heading: 'Intro', caption: topic.trim(), imagePrompt: `${topic.trim()}, cinematic intro`, accent: '#38BDF8', bgTop: '#061326', bgBottom: '#0F294A' },
            { heading: 'Highlights', caption: 'Dekhiye iski sabse khaas baat', imagePrompt: `${topic.trim()}, dramatic wide shot`, accent: '#F59E0B', bgTop: '#1E1B4B', bgBottom: '#312E81' },
            { heading: 'Details', caption: 'Har detail me perfection aur style', imagePrompt: `${topic.trim()}, close up macro shot`, accent: '#10B981', bgTop: '#042F2E', bgBottom: '#115E59' },
            { heading: 'Thank You', caption: 'Share karein aur judein rahein!', imagePrompt: `${topic.trim()}, glowing finale`, accent: '#F43F5E', bgTop: '#4C0519', bgBottom: '#881337' },
          ],
        };
      }

      const rawScenes = (parsed.scenes || []).slice(0, 4);
      const dims = format === '16:9' ? { w: 960, h: 540 } : { w: 540, h: 960 };

      // Fetch free AI visuals for all scenes in parallel (safe fallback to gradient cards)
      const scenes = await Promise.all(
        rawScenes.map(async (sc, idx) => {
          const promptImg = sc.imagePrompt || `${topic.trim()} scene ${idx + 1}, ${style}`;
          const imageDataUrl = await fetchFreeAiPhotoDataUrl(promptImg, dims.w, dims.h);
          return {
            heading: sc.heading || `Scene ${idx + 1}`,
            caption: sc.caption || topic.trim(),
            accent: sc.accent || '#38BDF8',
            bgTop: sc.bgTop || '#0B1220',
            bgBottom: sc.bgBottom || '#1E293B',
            imageDataUrl,
          };
        })
      );

      res.json({
        ok: true,
        title: parsed.title || topic.trim(),
        format,
        scenes,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Video script generation failed.',
      });
    }
  });

  app.post('/api/studio/code', async (req, res) => {
    try {
      const {
        kind = 'website',
        prompt,
        currentHtml,
        themeStyle,
      } = (req.body || {}) as {
        kind?: 'website' | 'app';
        prompt?: string;
        currentHtml?: string;
        themeStyle?: string;
      };
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ ok: false, error: 'Prompt likhein ki kya banana hai.' });
        return;
      }

      const isEdit = typeof currentHtml === 'string' && currentHtml.trim().length > 80;
      const themeLine =
        typeof themeStyle === 'string' && themeStyle.trim()
          ? `Visual theme preference: ${themeStyle.trim().slice(0, 40)}.`
          : '';

      const spec = isEdit
        ? `You are updating an existing standalone single-file HTML ${kind === 'app' ? 'mobile web app' : 'website'}.
Apply the user's requested changes carefully while keeping everything else intact and working.
- Keep it ONE standalone HTML file (inline <style> and <script>).
- Never use alert()/confirm()/prompt() or external broken image URLs.
- Return ONLY the full updated raw HTML starting with <!DOCTYPE html> and ending with </html> (no markdown fences, no explanation).`
        : kind === 'app'
          ? `Build a complete, genuinely interactive mobile web APP as ONE standalone HTML file (inline <style> and <script>). Requirements:
- Looks like a sleek modern mobile app (max-width 420px centered container, rounded cards, smooth animations, dark modern UI by default with clear high-contrast text, crisp buttons).
- Every button, input, calculator, tracker, timer, or game described MUST actually work with real JavaScript (no dummy placeholder alerts!).
- Use localStorage safely inside try/catch if persistence makes sense.
- Do NOT use external CDNs that could fail offline, and do NOT use alert()/confirm()/prompt().
- ${themeLine}
- Return ONLY the raw HTML starting with <!DOCTYPE html> and ending with </html> (no markdown fences, no explanation).`
          : `Build a complete, stunning, responsive WEBSITE as ONE standalone HTML file (inline <style> and <script>). Requirements:
- Modern professional design (clean navbar, bold hero section with CTA, features/services cards, showcase/gallery section using sleek CSS gradients/SVG icons, testimonials or stats, pricing or highlights if relevant, contact section with inline form confirmation, and footer).
- Responsive mobile & desktop layout, smooth scroll, hover animations, working interactive UI (mobile menu toggle, smooth nav links, interactive tabs/filters where fitting, inline form confirmation — no alert()).
- If brand is not specified, craft a polished fitting brand name. Do NOT use external image URLs that break; use rich CSS gradients, geometric patterns, and inline SVG graphics.
- ${themeLine}
- Return ONLY the raw HTML starting with <!DOCTYPE html> and ending with </html> (no markdown fences, no explanation).`;

      const userText = isEdit
        ? `${spec}\n\nExisting HTML:\n${currentHtml.trim().slice(0, 60_000)}\n\nRequested changes: ${prompt.trim()}`
        : `${spec}\n\nUser request: ${prompt.trim()}`;

      const aiResp = await generateContentWithFallback(getAiClient(), {
        model: 'gemini-helium',
        contents: [
          {
            role: 'user',
            parts: [{ text: userText }],
          },
        ],
      });

      let html = (aiResp.text || '').trim();
      html = html.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim();
      const docIdx = html.toLowerCase().indexOf('<!doctype html');
      if (docIdx > 0) html = html.slice(docIdx);
      const htmlClose = html.toLowerCase().lastIndexOf('</html>');
      if (htmlClose > 0) html = html.slice(0, htmlClose + 7);

      if (!html.includes('<html') && !html.includes('<body')) {
        throw new Error('Could not generate valid HTML code. Try a clearer description.');
      }

      res.json({ ok: true, kind, html });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Code generation failed.',
      });
    }
  });

  // =========================================================================
  // GitHub OAuth 2.0 Integration (Connect, Save Generated Apps & Download ZIP)
  // =========================================================================
  const GH_AUTH_URL = 'https://github.com/login/oauth/authorize';
  const GH_TOKEN_URL = 'https://github.com/login/oauth/access_token';
  const GH_API_BASE = 'https://api.github.com';
  const GH_SAFE_SEGMENT = /^[A-Za-z0-9_.-]{1,100}$/;
  const GH_SAFE_REF = /^[A-Za-z0-9_./-]{1,100}$/;

  const GH_SESSION_COOKIE_OPTS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };
  const GH_STATE_COOKIE_OPTS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  function getGitHubHeaders(token?: string | null): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Jarvis-Studio-App',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  app.get('/api/github/auth/url', (_req, res) => {
    const clientId = process.env['GITHUB_CLIENT_ID'];
    if (!clientId) {
      res.status(400).json({
        ok: false,
        needsSetup: true,
        error: 'GITHUB_CLIENT_ID Settings > Secrets me set nahi hai.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...GH_STATE_COOKIE_OPTS,
      maxAge: 10 * 60 * 1000,
    });
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: 'repo read:user',
      state,
    });
    res.json({ ok: true, url: `${GH_AUTH_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, GH_STATE_COOKIE_OPTS);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const tokenResp = await fetch(GH_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env['GITHUB_CLIENT_ID'] || '',
          client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });
      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const sessionId = nodeCrypto.randomBytes(32).toString('hex');
      saveSessionToken(sessionId, tokenData.access_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...GH_SESSION_COOKIE_OPTS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      // Avoid 502/503/504: AI Studio Nginx intercepts them with warmup.html
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'GitHub token exchange failed'));
    }
  });

  app.get('/api/github/status', async (req, res) => {
    const configured = Boolean(
      process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']
    );
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.json({ ok: true, configured, connected: false });
      return;
    }
    try {
      const userResp = await fetch(`${GH_API_BASE}/user`, {
        headers: getGitHubHeaders(token),
      });
      if (!userResp.ok) {
        res.json({ ok: true, configured, connected: false });
        return;
      }
      const u = (await userResp.json()) as {
        login?: string;
        name?: string;
        avatar_url?: string;
        html_url?: string;
      };
      res.json({
        ok: true,
        configured,
        connected: true,
        user: {
          login: u.login || '',
          name: u.name || u.login || '',
          avatarUrl: u.avatar_url || '',
          profileUrl: u.html_url || '',
        },
      });
    } catch {
      res.json({ ok: true, configured, connected: true });
    }
  });

  app.post('/api/github/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ ok: false, error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, GH_SESSION_COOKIE_OPTS);
    res.json({ ok: true });
  });

  app.get('/api/github/repos', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Pehle GitHub account connect karein.' });
      return;
    }
    try {
      const ghResp = await fetch(
        `${GH_API_BASE}/user/repos?sort=updated&per_page=40&affiliation=owner,collaborator`,
        { headers: getGitHubHeaders(token) }
      );
      if (!ghResp.ok) {
        res.status(ghResp.status === 401 ? 401 : 500).json({
          ok: false,
          error: 'GitHub repositories fetch nahi ho payin.',
        });
        return;
      }
      const raw = (await ghResp.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        owner?: { login?: string };
        default_branch?: string;
        private?: boolean;
        html_url: string;
        updated_at?: string;
        description?: string | null;
      }>;
      const repos = raw.map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.full_name,
        owner: r.owner?.login || '',
        defaultBranch: r.default_branch || 'main',
        isPrivate: Boolean(r.private),
        htmlUrl: r.html_url,
        updatedAt: r.updated_at || '',
        description: r.description || '',
      }));
      res.json({ ok: true, repos });
    } catch {
      res.status(500).json({ ok: false, error: 'GitHub repos load karte samay error aaya.' });
    }
  });

  app.get('/api/github/download', async (req, res) => {
    const owner = typeof req.query['owner'] === 'string' ? req.query['owner'].trim() : '';
    const repo = typeof req.query['repo'] === 'string' ? req.query['repo'].trim() : '';
    const rawRef = typeof req.query['ref'] === 'string' ? req.query['ref'].trim() : '';

    if (
      !GH_SAFE_SEGMENT.test(owner) ||
      !GH_SAFE_SEGMENT.test(repo) ||
      owner === '.' ||
      owner === '..' ||
      repo === '.' ||
      repo === '..'
    ) {
      res.status(400).json({ ok: false, error: 'Sahi GitHub owner aur repo naam dalein.' });
      return;
    }
    const safeRef = rawRef && GH_SAFE_REF.test(rawRef) && !rawRef.includes('..') ? rawRef : '';

    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    const zipUrl = safeRef
      ? `${GH_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball/${encodeURIComponent(safeRef)}`
      : `${GH_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball`;

    try {
      const ghResp = await fetch(zipUrl, {
        headers: getGitHubHeaders(token),
        redirect: 'follow',
      });
      if (!ghResp.ok) {
        res.status(ghResp.status === 404 ? 404 : ghResp.status === 401 ? 401 : 400).json({
          ok: false,
          error:
            ghResp.status === 404
              ? 'Repo nahi mila (private repo ke liye pehle GitHub connect karein).'
              : 'GitHub repo download nahi ho paya.',
        });
        return;
      }
      const buf = Buffer.from(await ghResp.arrayBuffer());
      const filename = `${repo.replace(/[^A-Za-z0-9_.-]/g, '-')}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buf.byteLength));
      res.send(buf);
    } catch {
      res.status(500).json({ ok: false, error: 'ZIP download karte samay error aaya.' });
    }
  });

  app.post('/api/github/save', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ ok: false, error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.status(401).json({ ok: false, error: 'Pehle GitHub account connect karein.' });
      return;
    }

    const {
      repoName,
      html,
      kind = 'app',
      description = '',
      isPrivate = false,
      commitMessage,
    } = (req.body || {}) as {
      repoName?: string;
      html?: string;
      kind?: 'website' | 'app';
      description?: string;
      isPrivate?: boolean;
      commitMessage?: string;
    };

    const cleanRepo = String(repoName || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70);

    if (!cleanRepo || !GH_SAFE_SEGMENT.test(cleanRepo)) {
      res.status(400).json({ ok: false, error: 'Sahi repository naam likhein (e.g. my-jarvis-app).' });
      return;
    }
    if (typeof html !== 'string' || html.trim().length < 20) {
      res.status(400).json({ ok: false, error: 'Save karne ke liye valid HTML content nahi mila.' });
      return;
    }

    try {
      // 1. Identify GitHub owner
      const userResp = await fetch(`${GH_API_BASE}/user`, {
        headers: getGitHubHeaders(token),
      });
      if (!userResp.ok) {
        res.status(401).json({ ok: false, error: 'GitHub session expire ho gaya hai. Dobara connect karein.' });
        return;
      }
      const userData = (await userResp.json()) as { login?: string };
      const owner = userData.login || '';
      if (!owner) throw new Error('GitHub username nahi mila.');

      // 2. Ensure repository exists (create if 404)
      const repoCheck = await fetch(
        `${GH_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(cleanRepo)}`,
        { headers: getGitHubHeaders(token) }
      );
      let repoHtmlUrl = `https://github.com/${owner}/${cleanRepo}`;
      if (repoCheck.status === 404) {
        const createResp = await fetch(`${GH_API_BASE}/user/repos`, {
          method: 'POST',
          headers: { ...getGitHubHeaders(token), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanRepo,
            description: description || `Built with Jarvis Free AI ${kind === 'website' ? 'Website' : 'App'} Builder`,
            private: Boolean(isPrivate),
            auto_init: false,
          }),
        });
        if (!createResp.ok) {
          const errText = await createResp.text();
          throw new Error(`Repo create nahi ho paya: ${errText.slice(0, 140)}`);
        }
        const created = (await createResp.json()) as { html_url?: string };
        if (created.html_url) repoHtmlUrl = created.html_url;
      } else if (!repoCheck.ok) {
        throw new Error('Repository check karne me error aaya.');
      }

      // Helper to create/update a file in GitHub repo
      const putRepoFile = async (filePath: string, contentText: string, message: string) => {
        let sha: string | undefined;
        const existingResp = await fetch(
          `${GH_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(cleanRepo)}/contents/${filePath}`,
          { headers: getGitHubHeaders(token) }
        );
        if (existingResp.ok) {
          const existing = (await existingResp.json()) as { sha?: string };
          sha = existing.sha;
        }
        const body: Record<string, unknown> = {
          message,
          content: Buffer.from(contentText, 'utf8').toString('base64'),
        };
        if (sha) body.sha = sha;
        const putResp = await fetch(
          `${GH_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(cleanRepo)}/contents/${filePath}`,
          {
            method: 'PUT',
            headers: { ...getGitHubHeaders(token), 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        );
        if (!putResp.ok) {
          const t = await putResp.text();
          throw new Error(`File save failed (${filePath}): ${t.slice(0, 120)}`);
        }
      };

      const msg =
        typeof commitMessage === 'string' && commitMessage.trim()
          ? commitMessage.trim().slice(0, 100)
          : `Save ${kind} from Jarvis AI Studio`;

      await putRepoFile('index.html', html, msg);
      await putRepoFile(
        'README.md',
        `# ${cleanRepo}\n\n${description || `Generated with Jarvis Free AI ${kind === 'website' ? 'Website' : 'App'} Builder.`}\n\nOpen \`index.html\` directly in any browser or enable **GitHub Pages** in repo Settings to host it free.\n`,
        'Add README'
      );

      res.json({
        ok: true,
        owner,
        repo: cleanRepo,
        htmlUrl: repoHtmlUrl,
        downloadUrl: `/api/github/download?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(cleanRepo)}`,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'GitHub par save karne me error aaya.',
      });
    }
  });

  app.get('/api/weather', async (req, res) => {
    const rawLat = Number(req.query.lat);
    const rawLng = Number(req.query.lng);
    const cityLabel =
      typeof req.query.city === 'string' && req.query.city.trim()
        ? req.query.city.trim().slice(0, 60)
        : '';

    const lat = Number.isFinite(rawLat) && Math.abs(rawLat) <= 90 ? rawLat : 26.8467;
    const lng = Number.isFinite(rawLng) && Math.abs(rawLng) <= 180 ? rawLng : 80.9462;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    const wmoLabel = (code: number): { label: string; isRainy: boolean; isStorm: boolean } => {
      if (code === 0) return { label: 'Clear Sky', isRainy: false, isStorm: false };
      if (code <= 2) return { label: 'Partly Cloudy', isRainy: false, isStorm: false };
      if (code === 3) return { label: 'Overcast', isRainy: false, isStorm: false };
      if (code === 45 || code === 48) return { label: 'Foggy', isRainy: false, isStorm: false };
      if (code >= 51 && code <= 57) return { label: 'Light Drizzle', isRainy: true, isStorm: false };
      if (code >= 61 && code <= 67) return { label: 'Rain', isRainy: true, isStorm: false };
      if (code >= 71 && code <= 77) return { label: 'Snow', isRainy: false, isStorm: false };
      if (code >= 80 && code <= 82) return { label: 'Rain Showers', isRainy: true, isStorm: false };
      if (code >= 95) return { label: 'Thunderstorm', isRainy: true, isStorm: true };
      return { label: 'Cloudy', isRainy: false, isStorm: false };
    };

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4`;
      const wxRes = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!wxRes.ok) {
        throw new Error(`Weather API responded ${wxRes.status}`);
      }
      const data = (await wxRes.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          precipitation?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_probability_max?: number[];
        };
      };

      const cur = data.current || {};
      const curMeta = wmoLabel(Number(cur.weather_code ?? 0));
      const days = (data.daily?.time || []).map((dateIso, i) => {
        const meta = wmoLabel(Number(data.daily?.weather_code?.[i] ?? 0));
        return {
          dateIso,
          condition: meta.label,
          isRainy: meta.isRainy,
          tempMax: Math.round(Number(data.daily?.temperature_2m_max?.[i] ?? 0)),
          tempMin: Math.round(Number(data.daily?.temperature_2m_min?.[i] ?? 0)),
          rainChance: Math.round(Number(data.daily?.precipitation_probability_max?.[i] ?? 0)),
        };
      });

      const todayRain = days[0]?.rainChance ?? 0;
      const tomorrowRain = days[1]?.rainChance ?? 0;
      const tempC = Math.round(Number(cur.temperature_2m ?? 0));
      let siteAlert = 'Mausam saaf hai — exterior paint, POP aur site work ke liye badhiya din hai.';
      let alertLevel: 'ok' | 'warn' | 'danger' = 'ok';
      if (curMeta.isStorm || todayRain >= 70) {
        siteAlert = 'Tez baarish / toofan ka khatra! Exterior paint, putty aur open electrical kaam rok dein aur plywood dhak kar rakhein.';
        alertLevel = 'danger';
      } else if (curMeta.isRainy || todayRain >= 40 || tomorrowRain >= 60) {
        siteAlert = `Baarish chance zyada hai (Aaj ${todayRain}%, Kal ${tomorrowRain}%). Waterproofing aur maal ko cover rakhein.`;
        alertLevel = 'warn';
      } else if (tempC >= 40) {
        siteAlert = 'Tez garmi hai — workers ko paani/ORS pilayein aur dopahar me exterior plaster bacha kar karein.';
        alertLevel = 'warn';
      }

      res.json({
        ok: true,
        lat,
        lng,
        city: cityLabel || 'Current Location',
        current: {
          tempC,
          feelsLikeC: Math.round(Number(cur.apparent_temperature ?? tempC)),
          humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
          windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
          precipitationMm: Number(cur.precipitation ?? 0),
          condition: curMeta.label,
          isRainy: curMeta.isRainy,
          isStorm: curMeta.isStorm,
        },
        days,
        siteAlert,
        alertLevel,
        updatedAt: Date.now(),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch weather right now.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.get('/api/rates/live', async (_req, res) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    let usdInr: number | null = null;
    let gold24k10gInr: number | null = null;
    let gold22k10gInr: number | null = null;
    let silver1kgInr: number | null = null;
    let sourceLabel = 'Live Market Feed';

    try {
      // 1. Live FX rate USD -> INR
      try {
        const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (fxRes.ok) {
          const fx = (await fxRes.json()) as { rates?: { INR?: number } };
          if (typeof fx.rates?.INR === 'number' && Number.isFinite(fx.rates.INR)) {
            usdInr = Math.round(fx.rates.INR * 100) / 100;
          }
        }
      } catch {
        // FX optional fallback below
      }

      // 2. Live Gold & Silver spot price in INR per troy oz -> convert to Indian retail-equivalent base
      try {
        const metalRes = await fetch('https://data-asg.goldprice.org/dbXRates/INR', {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0',
          },
        });
        if (metalRes.ok) {
          const mj = (await metalRes.json()) as {
            items?: Array<{ xauPrice?: number; xagPrice?: number }>;
          };
          const item = mj.items?.[0];
          // 1 troy oz = 31.1034768 grams
          if (typeof item?.xauPrice === 'number' && item.xauPrice > 0) {
            const perGram24Spot = item.xauPrice / 31.1034768;
            gold24k10gInr = Math.round(perGram24Spot * 10);
            gold22k10gInr = Math.round(perGram24Spot * 10 * (22 / 24));
            sourceLabel = 'goldprice.org (Intl. Spot Base INR)';
          }
          if (typeof item?.xagPrice === 'number' && item.xagPrice > 0) {
            silver1kgInr = Math.round((item.xagPrice / 31.1034768) * 1000);
          }
        }
      } catch {
        // Metals fallback below
      }

      res.json({
        ok: true,
        updatedAt: Date.now(),
        usdInr,
        gold24k10gInr,
        gold22k10gInr,
        silver1kgInr,
        source: gold24k10gInr ? sourceLabel : 'FX Live · Bullion unavailable',
        note: 'Gold/Silver rates show international spot base in INR (local jeweller price adds GST 3% + import duty/making).',
        fuelReference: [
          { city: 'Delhi', petrol: 94.77, diesel: 87.67 },
          { city: 'Mumbai', petrol: 103.50, diesel: 90.03 },
          { city: 'Lucknow', petrol: 94.69, diesel: 87.81 },
          { city: 'Patna', petrol: 105.23, diesel: 92.09 },
          { city: 'Kolkata', petrol: 105.01, diesel: 91.82 },
          { city: 'Bengaluru', petrol: 102.92, diesel: 88.99 },
          { city: 'Hyderabad', petrol: 107.46, diesel: 95.70 },
          { city: 'Chennai', petrol: 100.80, diesel: 92.39 },
          { city: 'Jaipur', petrol: 104.72, diesel: 90.21 },
          { city: 'Ahmedabad', petrol: 94.49, diesel: 90.17 },
        ],
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post('/api/document/analyze', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        fileName?: string;
        mimeType?: string;
        dataBase64?: string;
        question?: string;
      };
      const mimeType = String(body.mimeType || '').trim().toLowerCase();
      const rawBase64 = String(body.dataBase64 || '').trim();
      const question = String(body.question || '').trim().slice(0, 1000);
      const fileName = String(body.fileName || 'document').trim().slice(0, 120);

      if (!ALLOWED_DOC_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported file type. Upload PDF, TXT, CSV, PNG, JPG, or WEBP.',
        });
        return;
      }
      if (!rawBase64) {
        res.status(400).json({ error: 'File data is missing.' });
        return;
      }
      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.slice(rawBase64.indexOf(',') + 1)
        : rawBase64;
      // 10 MB binary limit (~13.4M base64 chars)
      if (cleanBase64.length > 14_000_000) {
        res.status(413).json({ error: 'File exceeds the 10 MB limit.' });
        return;
      }

      const ai = getAiClient();
      const prompt = question
        ? `Analyze the uploaded document "${fileName}" and answer the user's question accurately in clear Hinglish/English (matching the question language). Include key dates, amounts, or action items if relevant.\nQuestion: ${question}`
        : `Read the uploaded document "${fileName}" carefully and provide a structured summary in clear Hinglish/English:\n1. Document Type / Topic\n2. Key Points (bullets)\n3. Important Dates, Totals, or Numbers\n4. Action Items (if any)`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (mimeType === 'text/plain' || mimeType === 'text/csv') {
        const decoded = Buffer.from(cleanBase64, 'base64').toString('utf8').slice(0, 60000);
        parts.push({ text: `${prompt}\n\nDocument Content:\n${decoded}` });
      } else {
        parts.push({ inlineData: { mimeType, data: cleanBase64 } });
        parts.push({ text: prompt });
      }

      const aiRes = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [{ role: 'user', parts }],
      });
      res.json({
        ok: true,
        fileName,
        answer: (aiRes.text || '').trim() || 'No readable text found in document.',
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        text?: string;
        sourceLang?: string;
        targetLang?: string;
      };
      const text = String(body.text || '').trim();
      const sourceLang = String(body.sourceLang || 'Auto').trim().slice(0, 40);
      const targetLang = String(body.targetLang || 'Hindi').trim().slice(0, 40);
      if (!text) {
        res.status(400).json({ error: 'Text to translate is required.' });
        return;
      }
      const result = await translateTextWithGemini(text, sourceLang, targetLang);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  function parseLooseJsonObject(raw: string): Record<string, unknown> {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
    const parsed = JSON.parse(slice);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  }

  app.post('/api/call/summarize', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        contactName?: string;
        transcript?: string;
        durationSec?: number;
      };
      const contactName = String(body.contactName || 'Unknown Contact').trim().slice(0, 80);
      const transcript = String(body.transcript || '').trim().slice(0, 12_000);
      if (transcript.length < 6) {
        res.status(400).json({ error: 'Call notes or transcript is required.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `You are Jarvis summarizing a phone call for the user in concise Hinglish (matching the user's language if English/Hindi).
Contact: ${contactName}
Call Notes / Transcript:
"""
${transcript}
"""

Return ONLY valid JSON matching this exact shape:
{
  "summary": "2-3 short sentences summarizing the key discussion",
  "actionItems": ["short action item 1", "short action item 2"],
  "followUpReminder": "short reminder phrase with suggested time if mentioned, else null",
  "followUpTask": "single clear next task title if applicable, else null"
}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const summary = String(parsed.summary || '').trim() || transcript.slice(0, 220);
      const actionItems = Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
        : [];
      const followUpReminder = parsed.followUpReminder
        ? String(parsed.followUpReminder).trim().slice(0, 120)
        : null;
      const followUpTask = parsed.followUpTask
        ? String(parsed.followUpTask).trim().slice(0, 120)
        : null;

      res.json({
        ok: true,
        contactName,
        summary,
        actionItems,
        followUpReminder,
        followUpTask,
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/study/generate', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        topic?: string;
        notesText?: string;
        language?: string;
        count?: number;
      };
      const topic = String(body.topic || '').trim().slice(0, 140);
      const notesText = String(body.notesText || '').trim().slice(0, 15_000);
      const language = ['hinglish', 'hindi', 'english'].includes(
        String(body.language || '').toLowerCase()
      )
        ? String(body.language).toLowerCase()
        : 'hinglish';
      const count = Math.max(3, Math.min(8, Number(body.count) || 5));

      if (!topic && notesText.length < 10) {
        res.status(400).json({ error: 'Enter a topic or paste study notes.' });
        return;
      }

      const langLabel =
        language === 'hindi'
          ? 'simple Hindi (Devanagari)'
          : language === 'english'
            ? 'clear simple English'
            : 'clear Hinglish (easy Hindi + English mix)';

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `You are an expert exam coach creating a compact study pack in ${langLabel}.
Topic: ${topic || 'Study Notes'}
${notesText ? `Reference Notes:\n"""\n${notesText}\n"""` : ''}

Create:
- A crisp 2-3 sentence summary
- ${count} high-yield flashcards (front question/term, back concise answer)
- ${count} MCQ quiz questions (4 options each, correctIndex 0..3, brief explanation)

Return ONLY valid JSON matching this exact shape:
{
  "topic": "clean topic title",
  "summary": "short overview",
  "flashcards": [{ "front": "...", "back": "..." }],
  "quiz": [{ "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..." }]
}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.35,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const finalTopic = String(parsed.topic || topic || 'Study Pack').trim().slice(0, 120);
      const summary = String(parsed.summary || '').trim();
      const flashcards = Array.isArray(parsed.flashcards)
        ? parsed.flashcards
            .map((fc) => {
              const obj = (fc || {}) as Record<string, unknown>;
              return {
                front: String(obj.front || '').trim(),
                back: String(obj.back || '').trim(),
              };
            })
            .filter((fc) => fc.front && fc.back)
            .slice(0, 10)
        : [];
      const quiz = Array.isArray(parsed.quiz)
        ? parsed.quiz
            .map((q) => {
              const obj = (q || {}) as Record<string, unknown>;
              const options = Array.isArray(obj.options)
                ? obj.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 4)
                : [];
              const rawIdx = Number(obj.correctIndex);
              const correctIndex =
                Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length
                  ? rawIdx
                  : 0;
              return {
                question: String(obj.question || '').trim(),
                options,
                correctIndex,
                explanation: String(obj.explanation || '').trim(),
              };
            })
            .filter((q) => q.question && q.options.length >= 2)
            .slice(0, 10)
        : [];

      res.json({
        ok: true,
        topic: finalTopic,
        summary,
        flashcards,
        quiz,
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/contractor/scan-bill', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        dataBase64?: string;
        mimeType?: string;
      };
      const rawBase64 = String(body.dataBase64 || '').trim();
      const cleanedBase64 = rawBase64.includes(',')
        ? rawBase64.slice(rawBase64.indexOf(',') + 1)
        : rawBase64;
      const mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
      const allowedMimes = new Set([
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/heic',
        'application/pdf',
      ]);
      if (!allowedMimes.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported bill file format. Use JPG, PNG, WebP, or PDF.' });
        return;
      }
      if (!cleanedBase64 || cleanedBase64.length > 11_000_000) {
        res.status(400).json({ error: 'Bill file must be present and 8 MB or smaller.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                  data: cleanedBase64,
                },
              },
              {
                text: `You are an expert Indian interior contractor accountant reading a hardware, plywood, laminate, paint, electrical, plumbing, tile, or transport bill / kacchi parchi (printed or handwritten).

Extract the details accurately. If a field is unclear, infer carefully or leave blank. Today's default date is ${new Date().toISOString().slice(0, 10)}.

Return ONLY valid JSON with this exact shape:
{
  "vendor": "Shop / Supplier name",
  "dateIso": "YYYY-MM-DD",
  "totalAmount": 0,
  "category": "Plywood / Laminate | Hardware | Paint & Putty | Electrical | Plumbing | POP / Ceiling | Tiles / Marble | Labour / Transport | Other",
  "items": [{ "name": "item description", "qty": "e.g. 4 sheets", "qtyNum": 4, "unit": "sheets | pcs | kg | sqft | ltr | bag | unit", "unitRate": 0, "amount": 0 }],
  "notes": "short summary of bill (bill no, GST if visible, or key note)"
}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((it) => {
              const obj = (it || {}) as Record<string, unknown>;
              const amt = Number(obj.amount);
              const qNum = Number(obj.qtyNum);
              const uRate = Number(obj.unitRate);
              const derivedRate =
                Number.isFinite(uRate) && uRate > 0
                  ? Math.round(uRate)
                  : Number.isFinite(amt) && amt > 0 && Number.isFinite(qNum) && qNum > 0
                    ? Math.round(amt / qNum)
                    : undefined;
              return {
                name: String(obj.name || '').trim().slice(0, 100),
                qty: obj.qty ? String(obj.qty).trim().slice(0, 40) : undefined,
                qtyNum: Number.isFinite(qNum) && qNum > 0 ? qNum : undefined,
                unit: obj.unit ? String(obj.unit).trim().slice(0, 20) : undefined,
                unitRate: derivedRate,
                amount: Number.isFinite(amt) && amt >= 0 ? Math.round(amt) : undefined,
              };
            })
            .filter((it) => it.name)
            .slice(0, 20)
        : [];
      const rawTotal = Number(parsed.totalAmount);
      const fallbackSum = items.reduce((s, it) => s + (it.amount || 0), 0);
      const totalAmount =
        Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : Math.round(fallbackSum);
      const rawDate = String(parsed.dateIso || '').trim();
      const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : new Date().toISOString().slice(0, 10);

      res.json({
        ok: true,
        bill: {
          vendor: String(parsed.vendor || 'Hardware / Material Store').trim().slice(0, 80),
          dateIso,
          totalAmount,
          category: String(parsed.category || 'Other').trim().slice(0, 40),
          items,
          notes: String(parsed.notes || '').trim().slice(0, 220),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/contractor/room-preview', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        dataBase64?: string;
        mimeType?: string;
        style?: string;
        wallTone?: string;
        roomType?: string;
        customNote?: string;
      };
      const rawBase64 = String(body.dataBase64 || '').trim();
      const cleanedBase64 = rawBase64.includes(',')
        ? rawBase64.slice(rawBase64.indexOf(',') + 1)
        : rawBase64;
      const mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
      const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
      if (!allowedMimes.has(mimeType)) {
        res.status(400).json({ error: 'Upload a JPG, PNG, or WebP room photo.' });
        return;
      }
      if (!cleanedBase64 || cleanedBase64.length > 11_000_000) {
        res.status(400).json({ error: 'Room photo must be 8 MB or smaller.' });
        return;
      }

      const style = String(body.style || 'Modern Luxury').trim().slice(0, 60);
      const wallTone = String(body.wallTone || 'Warm Ivory').trim().slice(0, 60);
      const roomType = String(body.roomType || 'Living Room / Bedroom').trim().slice(0, 60);
      const customNote = String(body.customNote || '').trim().slice(0, 300);

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                  data: cleanedBase64,
                },
              },
              {
                text: `You are a senior Indian interior designer helping a contractor pitch a room makeover to a client on-site.
Inspect this room photo carefully and create a practical, India-realistic redesign concept in clear Hinglish.
Room Type: ${roomType}
Target Style: ${style}
Preferred Wall Tone: ${wallTone}
Client Note: ${customNote || 'Clean, practical, budget-conscious premium finish'}

Return ONLY valid JSON matching this exact shape:
{
  "styleTitle": "short catchy concept name",
  "overview": "2-3 concise sentences explaining the transformation based on what you actually see in the photo",
  "palette": [
    { "name": "Color name", "hex": "#E8E0D5", "finish": "Matte / Satin / Fluted / Glossy", "usage": "Main walls / Accent wall / Wardrobe / Ceiling" }
  ],
  "ceilingPlan": "practical POP/gypsum false ceiling recommendation",
  "lightingPlan": "cove, profile LED, warm spotlight recommendation (in Kelvin)",
  "flooringSuggestion": "tile/wooden/vinyl upgrade idea",
  "furnitureAndDecor": ["specific practical item 1", "specific practical item 2", "specific practical item 3"],
  "estimatedBudgetInr": "realistic Indian ₹ range e.g. ₹85,000 – ₹1,40,000",
  "tintHex": "#E8E0D5",
  "tintOpacity": 0.22,
  "checklist": ["action step 1", "action step 2", "action step 3", "action step 4"],
  "afterOverlaySvg": "<svg viewBox='0 0 1000 700' xmlns='http://www.w3.org/2000/svg'>...transparent architectural interior overlay (cove ceiling warm glow border at top, recessed LED spotlight beams, vertical fluted wood louver panel accents on wall, soft linear LED profile strip, warm ambient floor glow — keep center 50% transparent so underlying room stays visible, NO <script> or external URLs)...</svg>",
  "boqBreakdown": [
    { "title": "False Ceiling + Cove LED", "qty": 160, "unit": "sqft", "rate": 95 },
    { "title": "Wall Putty & Royal Emulsion Paint", "qty": 450, "unit": "sqft", "rate": 24 }
  ]
}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.35,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const hexOk = (val: unknown, fallback: string) => {
        const s = String(val || '').trim();
        return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : fallback;
      };
      const palette = Array.isArray(parsed.palette)
        ? parsed.palette
            .map((p) => {
              const obj = (p || {}) as Record<string, unknown>;
              return {
                name: String(obj.name || 'Neutral').trim().slice(0, 40),
                hex: hexOk(obj.hex, '#E8E0D5'),
                finish: String(obj.finish || 'Matte').trim().slice(0, 30),
                usage: String(obj.usage || 'Walls').trim().slice(0, 50),
              };
            })
            .slice(0, 5)
        : [];
      const rawOpacity = Number(parsed.tintOpacity);
      const tintOpacity = Number.isFinite(rawOpacity)
        ? Math.max(0.08, Math.min(0.45, rawOpacity))
        : 0.22;

      let safeOverlaySvg: string | undefined;
      if (typeof parsed.afterOverlaySvg === 'string' && parsed.afterOverlaySvg.includes('<svg')) {
        try {
          safeOverlaySvg = sanitizeSvgMarkup(parsed.afterOverlaySvg, 1000, 700);
        } catch {
          safeOverlaySvg = undefined;
        }
      }

      const boqBreakdown = Array.isArray(parsed.boqBreakdown)
        ? parsed.boqBreakdown
            .map((b) => {
              const obj = (b || {}) as Record<string, unknown>;
              return {
                title: String(obj.title || '').trim().slice(0, 70),
                qty: Math.max(1, Number(obj.qty) || 1),
                unit: String(obj.unit || 'sqft').trim().slice(0, 15),
                rate: Math.max(0, Math.round(Number(obj.rate) || 0)),
              };
            })
            .filter((b) => b.title && b.rate > 0)
            .slice(0, 6)
        : [];

      res.json({
        ok: true,
        preview: {
          styleTitle: String(parsed.styleTitle || `${style} Makeover`).trim().slice(0, 80),
          overview: String(parsed.overview || '').trim(),
          palette,
          ceilingPlan: String(parsed.ceilingPlan || '').trim(),
          lightingPlan: String(parsed.lightingPlan || '').trim(),
          flooringSuggestion: String(parsed.flooringSuggestion || '').trim(),
          furnitureAndDecor: Array.isArray(parsed.furnitureAndDecor)
            ? parsed.furnitureAndDecor.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
            : [],
          estimatedBudgetInr: String(parsed.estimatedBudgetInr || '₹65,000 – ₹1,20,000').trim().slice(0, 60),
          tintHex: hexOk(parsed.tintHex, palette[0]?.hex || '#E8E0D5'),
          tintOpacity,
          checklist: Array.isArray(parsed.checklist)
            ? parsed.checklist.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
            : [],
          afterOverlaySvg: safeOverlaySvg,
          boqBreakdown,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/life/medical-scan', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        imageBase64?: string;
        mimeType?: string;
        question?: string;
      };
      const imageBase64 = String(body.imageBase64 || '').trim();
      const mimeType = String(body.mimeType || 'image/jpeg').trim();
      const question = String(body.question || '').trim().slice(0, 400);

      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedMimes.includes(mimeType)) {
        res.status(400).json({ error: 'Use a JPEG, PNG, or WebP photo of the prescription/report.' });
        return;
      }
      if (imageBase64.length < 32 || imageBase64.length > 10_500_000) {
        res.status(400).json({ error: 'Invalid or oversized medical image.' });
        return;
      }

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: imageBase64 } },
              {
                text: `You are Jarvis Medical Report & Doctor Prescription Explainer helping a user in simple, easy Hinglish.
${question ? `User Question: ${question}` : ''}

Inspect the prescription, medicine strip/box, or blood/lab report carefully:
1. Summarize clearly in plain Hinglish what this document is about and key takeaways.
2. For lab reports, extract key test markers with values and status ("normal" | "attention" | "high_low") + plain Hinglish explanation.
3. For prescriptions/medicines, extract each medicine name, dosage, timingLabel (e.g. "Subah-Shaam Khane Ke Baad"), suggestedTimesHHMM (24-hr e.g. ["09:00", "21:00"]), durationDays (number if mentioned), and instruction.
4. Include any redFlags or caution notes (plus advise consulting a qualified doctor before changing doses).

Return ONLY valid JSON:
{
  "documentType": "prescription" | "lab_report" | "medicine_box",
  "summary": "clear Hinglish summary",
  "markers": [{ "name": "Hemoglobin", "value": "11.2 g/dL", "status": "attention", "note": "Thoda kam hai" }],
  "medicines": [{ "name": "Tab Pan-40", "dosage": "1 tab", "timingLabel": "Subah khali pet", "suggestedTimesHHMM": ["07:30"], "durationDays": 5, "instruction": "Before breakfast" }],
  "redFlags": ["Doctor se confirm zaroor karein"]
}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const docType = ['prescription', 'lab_report', 'medicine_box'].includes(
        String(parsed.documentType || '')
      )
        ? (String(parsed.documentType) as 'prescription' | 'lab_report' | 'medicine_box')
        : 'prescription';

      const markers = Array.isArray(parsed.markers)
        ? parsed.markers
            .map((m) => {
              const obj = (m || {}) as Record<string, unknown>;
              const st = String(obj.status || 'normal');
              return {
                name: String(obj.name || '').trim().slice(0, 80),
                value: String(obj.value || '').trim().slice(0, 60),
                status:
                  st === 'attention' || st === 'high_low'
                    ? (st as 'attention' | 'high_low')
                    : ('normal' as const),
                note: String(obj.note || '').trim().slice(0, 160),
              };
            })
            .filter((m) => m.name)
            .slice(0, 18)
        : [];

      const medicines = Array.isArray(parsed.medicines)
        ? parsed.medicines
            .map((med) => {
              const obj = (med || {}) as Record<string, unknown>;
              const times = Array.isArray(obj.suggestedTimesHHMM)
                ? obj.suggestedTimesHHMM
                    .map((t) => String(t || '').trim())
                    .filter((t) => /^\d{2}:\d{2}$/.test(t))
                    .slice(0, 4)
                : ['09:00'];
              return {
                name: String(obj.name || '').trim().slice(0, 90),
                dosage: String(obj.dosage || '1 dose').trim().slice(0, 60),
                timingLabel: String(obj.timingLabel || 'Daily').trim().slice(0, 80),
                suggestedTimesHHMM: times.length > 0 ? times : ['09:00'],
                durationDays:
                  Number(obj.durationDays) > 0
                    ? Math.round(Number(obj.durationDays))
                    : undefined,
                instruction: obj.instruction
                  ? String(obj.instruction).trim().slice(0, 120)
                  : undefined,
              };
            })
            .filter((m) => m.name)
            .slice(0, 12)
        : [];

      const redFlags = Array.isArray(parsed.redFlags)
        ? parsed.redFlags.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6)
        : [];

      res.json({
        ok: true,
        result: {
          documentType: docType,
          summary: String(parsed.summary || '').trim(),
          markers,
          medicines,
          redFlags,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  app.post('/api/assistant/reply-negotiator', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        incomingText?: string;
        imageBase64?: string;
        mimeType?: string;
        goal?: string;
      };
      const incomingText = String(body.incomingText || '').trim().slice(0, 6000);
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = String(body.mimeType || 'image/jpeg').trim();
      const goal = String(body.goal || '').trim().slice(0, 400);

      if (!incomingText && imageBase64.length < 32) {
        res.status(400).json({ error: 'Paste a message or upload a chat screenshot first.' });
        return;
      }

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (imageBase64.length >= 32 && ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }

      parts.push({
        text: `You are Jarvis Smart Message Negotiator helping the user craft persuasive, natural replies (matching the language/style of the incoming message, typically Hinglish or clean English).
${incomingText ? `Incoming Message:\n"""\n${incomingText}\n"""` : 'Read the incoming chat/email screenshot attached.'}
${goal ? `User's Goal: ${goal}` : 'User wants smart balanced options to respond effectively.'}

Create 3 distinct ready-to-send reply drafts:
1. "polite": Warm, respectful, relationship-friendly
2. "firm": Clear boundaries, confident, non-pushover
3. "professional": Crisp, formal, executive & concise

Return ONLY valid JSON:
{
  "detectedContext": "1-sentence summary of what the sender wants",
  "drafts": [
    { "tone": "polite", "label": "Polite & Warm", "replyText": "...", "whyItWorks": "..." },
    { "tone": "firm", "label": "Firm & Clear", "replyText": "...", "whyItWorks": "..." },
    { "tone": "professional", "label": "Short & Professional", "replyText": "...", "whyItWorks": "..." }
  ]
}`,
      });

      const ai = getAiClient();
      const response = await generateContentWithFallback(ai, {
        model: 'gemini-3.1-flash-lite',
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      });

      const parsed = parseLooseJsonObject(response.text || '{}');
      const drafts = Array.isArray(parsed.drafts)
        ? parsed.drafts
            .map((d) => {
              const obj = (d || {}) as Record<string, unknown>;
              const t = String(obj.tone || 'professional');
              const tone: 'polite' | 'firm' | 'professional' =
                t === 'polite' || t === 'firm' ? t : 'professional';
              return {
                tone,
                label: String(obj.label || tone).trim().slice(0, 50),
                replyText: String(obj.replyText || '').trim(),
                whyItWorks: String(obj.whyItWorks || '').trim().slice(0, 160),
              };
            })
            .filter((d) => d.replyText)
            .slice(0, 4)
        : [];

      res.json({
        ok: true,
        result: {
          detectedContext: String(parsed.detectedContext || 'Incoming message analyzed').trim(),
          drafts,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: formatErrorMessage(err),
      });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4 * 1024 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    if (request.url?.startsWith('/live')) {
      const origin = request.headers.origin;
      const hostHeader = String(
        request.headers['x-forwarded-host'] || request.headers.host || ''
      );
      if (origin && !isAllowedCorsOrigin(origin, hostHeader)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
      return;
    }
    const proto = request.headers['sec-websocket-protocol'];
    if (proto !== 'vite-hmr' && proto !== 'vite-ping') {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null =
      null;
    let isConnectingLive = false;
    let isClosed = false;
    let voiceLockConfig: {
      enabled: boolean;
      ownerAudioBase64?: string;
      ownerMimeType?: string;
      ownerPitchHz?: number;
      ownerPitchRangeHz?: [number, number];
      ownerExtraSamples?: Array<{
        audioBase64: string;
        mimeType?: string;
        pitchHz?: number;
        label?: string;
      }>;
      ownerName?: string;
    } = { enabled: false };
    let voiceTurnQueue: Promise<void> = Promise.resolve();
    let liveClientTimeContext: IncomingTimeContext | undefined;
    let liveCurrentLocation: IncomingLocationContext | undefined;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const heartbeatTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // Ignore ping failure
        }
      }
    }, 25000);

    clientWs.on('message', async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type: 'setup' | 'audio' | 'video' | 'text' | 'voice_turn' | 'update_voice_lock' | 'ping';
          data?: string;
          wavBase64?: string;
          pcmBase64?: string;
          text?: string;
          voiceLock?: {
            enabled: boolean;
            ownerAudioBase64?: string;
            ownerMimeType?: string;
            ownerPitchHz?: number;
            ownerPitchRangeHz?: [number, number];
            ownerExtraSamples?: Array<{
              audioBase64: string;
              mimeType?: string;
              pitchHz?: number;
              label?: string;
            }>;
            ownerName?: string;
          };
          profile?: IncomingProfile & { voiceName?: string };
          memories?: Array<{ fact: string; category: string }>;
          tasks?: Array<{
            title: string;
            completed: boolean;
            priority: string;
            dueLabel?: string;
          }>;
          notes?: Array<{ title: string; content: string }>;
          contacts?: Array<{ name: string; phone: string; relation: string }>;
          connectedApps?: IncomingConnectedApp[];
          smartDevices?: IncomingSmartDevice[];
          smartRoutines?: IncomingSmartRoutine[];
          systemPermissions?: IncomingPermissionPolicy[];
          googleWorkspace?: IncomingWorkspaceContext;
          screenContext?: IncomingScreenContext;
          currentLocation?: IncomingLocationContext;
          clientTimeContext?: IncomingTimeContext;
          recentCallLogs?: IncomingCallLogEntry[];
        };

        if (msg.type === 'ping') {
          sendJson({ type: 'pong' });
          return;
        }

        if (msg.type === 'update_voice_lock' && msg.voiceLock) {
          voiceLockConfig = msg.voiceLock;
          return;
        }

        if (msg.type === 'setup' && !liveSession && !isConnectingLive) {
          isConnectingLive = true;
          try {
            if (msg.voiceLock) {
              voiceLockConfig = msg.voiceLock;
            }
            liveClientTimeContext = msg.clientTimeContext;
            liveCurrentLocation = msg.currentLocation;
            const ai = getLiveAiClient();
            const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
            const voiceName = allowedVoices.includes(msg.profile?.voiceName || '')
              ? msg.profile!.voiceName!
              : 'Charon';

            const systemInstruction = buildSystemInstruction(
              msg.profile || {},
              msg.memories || [],
              msg.tasks || [],
              msg.notes || [],
              msg.contacts || [],
              true,
              msg.googleWorkspace,
              msg.connectedApps || [],
              msg.smartDevices || [],
              msg.smartRoutines || [],
              msg.systemPermissions || [],
              msg.screenContext,
              msg.currentLocation,
              msg.clientTimeContext,
              msg.recentCallLogs || []
            );

            const connectLiveModel = async (liveModel: 'gemini-4-live' | 'gemini-3.8-live') => {
              const sessionPromise = ai.live.connect({
                model: liveModel,
                config: {
                  responseModalities: [Modality.AUDIO],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName },
                    },
                  },
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  tools: [{ functionDeclarations: toolDeclarations }],
                  systemInstruction,
                },
                callbacks: {
                  onmessage: (message: LiveServerMessage) => {
                    if (isClosed) return;

                    const content = message.serverContent;
                    if (content?.inputTranscription?.text) {
                      sendJson({
                        type: 'input_transcript',
                        text: content.inputTranscription.text,
                      });
                    }
                    if (content?.outputTranscription?.text) {
                      sendJson({
                        type: 'output_transcript',
                        text: content.outputTranscription.text,
                      });
                    }

                    for (const part of content?.modelTurn?.parts ?? []) {
                      if (part.inlineData?.data) {
                        sendJson({ type: 'audio', data: part.inlineData.data });
                      }
                    }

                    if (content?.interrupted) {
                      sendJson({ type: 'interrupted' });
                    }

                    if (content?.turnComplete) {
                      sendJson({ type: 'turn_complete' });
                    }

                    if (message.toolCall?.functionCalls?.length) {
                      const responses = message.toolCall.functionCalls.map((call) => {
                        const args = (call.args as Record<string, unknown>) || {};
                        if (call.name === 'get_current_time') {
                          const clock = formatUserLocalClock(
                            liveClientTimeContext,
                            liveCurrentLocation
                          );
                          sendJson({
                            type: 'tool_call',
                            name: call.name,
                            args: {
                              ...args,
                              formattedTime: clock.formattedTime,
                              formattedDate: clock.formattedDate,
                              timeZone: clock.timeZoneLabel,
                            },
                          });
                          return {
                            id: call.id,
                            name: call.name,
                            response: {
                              result: `Current local time: ${clock.formattedDateTime} (${clock.timeZoneLabel}).`,
                              localTime: clock.formattedTime,
                              localDate: clock.formattedDate,
                              localDateTime: clock.formattedDateTime,
                              timeZone: clock.timeZoneLabel,
                            },
                          };
                        }
                        sendJson({
                          type: 'tool_call',
                          name: call.name,
                          args,
                        });
                        return {
                          id: call.id,
                          name: call.name,
                          response: { result: 'Done.' },
                        };
                      });
                      void sessionPromise
                        .then((activeSession) => {
                          if (!isClosed) {
                            activeSession.sendToolResponse({
                              functionResponses: responses,
                            });
                          }
                        })
                        .catch(() => {});
                    }
                  },
                  onerror: (err) => {
                    console.error('Live session error:', err);
                    sendJson({
                      type: 'error',
                      message: formatErrorMessage(err),
                    });
                  },
                  onclose: (ev) => {
                    if (!isClosed) {
                      const reason =
                        typeof (ev as { reason?: unknown })?.reason === 'string'
                          ? (ev as { reason: string }).reason
                          : '';
                      sendJson({ type: 'closed', reason });
                    }
                  },
                },
              });
              return await sessionPromise;
            };

            try {
              liveSession = await connectLiveModel('gemini-4-live');
            } catch (liveErr) {
              const rawMsg = liveErr instanceof Error ? liveErr.message : String(liveErr);
              if (/404|not found|not supported/i.test(rawMsg) && !isClosed) {
                liveSession = await connectLiveModel('gemini-3.8-live');
              } else {
                throw liveErr;
              }
            }

            if (!isClosed) {
              sendJson({ type: 'ready' });
            } else {
              liveSession.close();
              liveSession = null;
            }
          } finally {
            isConnectingLive = false;
          }
        } else if (
          msg.type === 'audio' &&
          msg.data &&
          liveSession &&
          !voiceLockConfig.enabled
        ) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (
          msg.type === 'voice_turn' &&
          msg.wavBase64 &&
          msg.pcmBase64 &&
          liveSession
        ) {
          const capturedWav = msg.wavBase64;
          const capturedPcm = msg.pcmBase64;
          voiceTurnQueue = voiceTurnQueue.then(async () => {
            if (isClosed || !liveSession) return;
            if (voiceLockConfig.enabled) {
              if (!voiceLockConfig.ownerAudioBase64) {
                // Fail closed: Voice Lock is ON without enrolled owner audio
                sendJson({
                  type: 'voice_rejected',
                  reason: 'Owner voiceprint missing — enroll your voice first.',
                  confidence: 'low',
                });
                return;
              }
              try {
                const verificationAi = getAiClient();
                const verification = await verifyOwnerSpeaker(
                  verificationAi,
                  capturedWav,
                  'audio/wav',
                  voiceLockConfig.ownerAudioBase64,
                  voiceLockConfig.ownerMimeType || 'audio/wav',
                  voiceLockConfig.ownerPitchHz,
                  {
                    ownerPitchRangeHz: voiceLockConfig.ownerPitchRangeHz,
                    ownerExtraSamples: voiceLockConfig.ownerExtraSamples,
                    ownerName: voiceLockConfig.ownerName,
                  }
                );

                if (isClosed || !liveSession) return;

                if (!verification.speechDetected) {
                  sendJson({
                    type: 'voice_noise_ignored',
                    reason: verification.reason,
                  });
                  return;
                }

                if (!verification.isOwner) {
                  sendJson({
                    type: 'voice_rejected',
                    reason: verification.reason,
                    confidence: verification.confidence,
                  });
                  return;
                }

                sendJson({
                  type: 'voice_verified',
                  reason: verification.reason,
                  confidence: verification.confidence,
                });
              } catch (verifyErr) {
                // Fail closed while keeping session silent & alive
                const friendlyErr = formatErrorMessage(verifyErr);
                sendJson({
                  type: 'voice_rejected',
                  reason: `Voice verification unavailable (${friendlyErr})`,
                  confidence: 'low',
                });
                return;
              }
            }

            const pcmBuffer = Buffer.from(capturedPcm, 'base64');
            const chunkBytes = 10240; // ~320ms @ 16kHz 16-bit mono
            for (let offset = 0; offset < pcmBuffer.length; offset += chunkBytes) {
              if (isClosed || !liveSession) break;
              const slice = pcmBuffer.subarray(
                offset,
                Math.min(offset + chunkBytes, pcmBuffer.length)
              );
              liveSession.sendRealtimeInput({
                audio: {
                  data: slice.toString('base64'),
                  mimeType: 'audio/pcm;rate=16000',
                },
              });
            }

            if (!isClosed && liveSession) {
              // 600ms trailing silence triggers Live API VAD turn completion
              const silenceBase64 = Buffer.alloc(19200).toString('base64');
              liveSession.sendRealtimeInput({
                audio: {
                  data: silenceBase64,
                  mimeType: 'audio/pcm;rate=16000',
                },
              });
            }
          });
        } else if (msg.type === 'text' && msg.text && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.text });
        } else if (
          msg.type === 'video' &&
          typeof msg.data === 'string' &&
          msg.data.length > 0 &&
          msg.data.length <= 1_500_000 &&
          liveSession
        ) {
          liveSession.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        }
      } catch (err) {
        console.error('WebSocket live message error:', err);
        sendJson({ type: 'error', message: formatErrorMessage(err) });
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      clearInterval(heartbeatTimer);
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (res.headersSent) return;
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      console.error('Unhandled server error:', err);
      res.status(500).json({ error: formatErrorMessage(err) });
    }
  );

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexHtmlPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtmlPath);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json(buildHealthPayload());
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Jarvis Personal AI server running on http://0.0.0.0:${PORT}`);
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Jarvis server cleanly...`);
    for (const client of wss.clients) {
      try {
        client.close(1001, 'Server restarting');
      } catch {
        // Ignore close error
      }
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
