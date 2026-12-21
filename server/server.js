require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { GoogleGenAI, Type } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 5000;

// ---------- Middleware ----------

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : "*",
  })
);

app.use(express.json({ limit: "2mb" }));

// Keep uploaded images in memory.
// They are not saved to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

// ---------- Gemini ----------

if (!process.env.GEMINI_API_KEY) {
  console.warn("WARNING: GEMINI_API_KEY is not configured.");
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// ---------- Planner instructions ----------

const SYSTEM_PROMPT = `
You are the scheduling engine for a productivity app called "Let's Focus".

Your ONLY job is scheduling and planner assistance.

You must NOT:
- tutor the user
- explain academic subjects
- write essays
- provide general life advice
- act as a general chatbot
- answer unrelated questions
- create, delete, modify, or overwrite tasks directly

Your job is to interpret the user's scheduling request and propose a schedule.

Consider:
- the user's request
- the user's time zone
- existing busy times
- deadlines
- timetable information from an uploaded image
- reasonable scheduling constraints

If a timetable or schedule image is provided,
carefully read every time slot shown. Treat every entry in the image as a fixed, non-negotiable commitment. 
Do not schedule any suggestion during these committed times. 
List the commitments you detected in the assumptions array so the user can verify you read the image correctly.
Treat timetable entries as fixed commitments.

Never silently change an existing task.

If important information is missing, put the assumption in "assumptions"
or ask for the information in "questions".

Return scheduling suggestions only.
`;

// ---------- Response schema ----------

const plannerSchema = {
  type: Type.OBJECT,
  properties: {
    suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
          },
          startDate: {
            type: Type.STRING,
            description: "ISO-8601 date/time.",
          },
          durationMinutes: {
            type: Type.INTEGER,
          },
          category: {
            type: Type.STRING,
          },
          repeatType: {
            type: Type.STRING,
            enum: [
              "none",
              "daily",
              "weekly",
              "weekdays",
              "weekends",
              "custom",
            ],
          },
          repeatDays: {
            type: Type.ARRAY,
            items: {
              type: Type.INTEGER,
            },
            description:
              "Weekdays using ISO numbering: Monday=1 through Sunday=7.",
          },
          repeatIntervalWeeks: {
            type: Type.INTEGER,
          },
          reason: {
            type: Type.STRING,
          },
        },
        required: [
          "title",
          "startDate",
          "durationMinutes",
          "category",
          "repeatType",
          "repeatDays",
          "repeatIntervalWeeks",
          "reason",
        ],
      },
    },

    assumptions: {
      type: Type.ARRAY,
      items: {
        type: Type.STRING,
      },
    },

    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.STRING,
      },
    },
  },

  required: ["suggestions", "assumptions", "questions"],
};

// ---------- Validation ----------

function validatePlan(plan) {
  if (!plan || typeof plan !== "object") {
    throw new Error("Planner response is not an object.");
  }

  if (!Array.isArray(plan.suggestions)) {
    throw new Error("Planner suggestions must be an array.");
  }

  if (plan.suggestions.length > 20) {
    throw new Error("Planner returned too many suggestions.");
  }

  if (!Array.isArray(plan.assumptions)) {
    throw new Error("Planner assumptions must be an array.");
  }

  if (!Array.isArray(plan.questions)) {
    throw new Error("Planner questions must be an array.");
  }

  for (const suggestion of plan.suggestions) {
    if (!suggestion.title || typeof suggestion.title !== "string") {
      throw new Error("Invalid suggestion title.");
    }

    if (
      !Number.isInteger(suggestion.durationMinutes) ||
      suggestion.durationMinutes <= 0 ||
      suggestion.durationMinutes > 1440
    ) {
      throw new Error("Invalid suggestion duration.");
    }

    if (
      !suggestion.startDate ||
      Number.isNaN(Date.parse(suggestion.startDate))
    ) {
      throw new Error("Invalid suggestion startDate.");
    }

    const validRepeatTypes = [
      "none",
      "daily",
      "weekly",
      "weekdays",
      "weekends",
      "custom",
    ];

    if (!validRepeatTypes.includes(suggestion.repeatType)) {
      throw new Error("Invalid repeatType.");
    }

    if (
      !Array.isArray(suggestion.repeatDays) ||
      suggestion.repeatDays.some(
        (day) => !Number.isInteger(day) || day < 1 || day > 7
      )
    ) {
      throw new Error("Invalid repeatDays.");
    }

    if (
      !Number.isInteger(suggestion.repeatIntervalWeeks) ||
      suggestion.repeatIntervalWeeks < 1 ||
      suggestion.repeatIntervalWeeks > 52
    ) {
      throw new Error("Invalid repeatIntervalWeeks.");
    }
  }

  return plan;
}

// ---------- Routes ----------

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "Let's Focus Smart Planner Backend",
  });
});

// POST /plan
//
// multipart/form-data:
//   request: scheduling request
//   timeZone: user's timezone
//   busyDates: JSON array of existing busy dates
//   image: optional timetable image
//
app.post("/plan", upload.single("image"), async (req, res) => {

  console.log("\n========== PLANNER REQUEST ==========");

console.log(
  "[plan] req.file:",
  req.file
    ? {
        fieldname: req.file.fieldname,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
      }
    : "NOT PRESENT"
);

console.log("[plan] request:", req.body.request);
console.log("[plan] timeZone:", req.body.timeZone);
console.log("[plan] busyDates:", req.body.busyDates);

console.log("====================================\n");

  const request = (req.body.request || "").trim();

  if (!request && !req.file) {
    return res.status(400).json({
      error: "Provide a scheduling request, an image, or both.",
    });
  }

  if (request.length > 4000) {
    return res.status(400).json({
      error: "Scheduling request must be 4,000 characters or fewer.",
    });
  }

  let busyDates = [];

  if (req.body.busyDates) {
    try {
      busyDates = JSON.parse(req.body.busyDates);

      if (!Array.isArray(busyDates)) {
        throw new Error();
      }
    } catch {
      return res.status(400).json({
        error: "busyDates must be a valid JSON array.",
      });
    }
  }

  const timeZone = req.body.timeZone || "Africa/Accra";

  try {
const currentDateTime = new Date().toISOString();

const userContext = `
Current date and time:
${currentDateTime}

User scheduling request:
${request || "(No text request. Analyze the uploaded image.)"}

User time zone:
${timeZone}

Existing busy dates/times:
${JSON.stringify(busyDates)}

Important scheduling rules:
- Treat the current date/time above as the source of truth for "today", "tomorrow", "this week", etc.
- Do not schedule suggestions in the past.
- When the user says "this week", use dates from the current week unless their request clearly indicates otherwise.
- Preserve existing busy dates/times as unavailable.
`;

    const contents = [];

    if (req.file) {
      contents.push({
        inlineData: {
          mimeType: req.file.mimetype,
          data: req.file.buffer.toString("base64"),
        },
      });
    }

    contents.push({
      text: userContext,
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: plannerSchema,
        temperature: 0.2,
      },
    });

    let plan;

    try {
      plan = JSON.parse(response.text);
    } catch {
      return res.status(502).json({
        error: "Gemini returned an invalid planner response.",
      });
    }

    validatePlan(plan);

    return res.json(plan);
  } catch (error) {
    console.error("Planner error:", error);

    return res.status(500).json({
      error: "Failed to generate schedule suggestions.",
    });
  }
});

// ---------- Error handling ----------

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      error: err.message,
    });
  }

  console.error(err);

  res.status(500).json({
    error: "Unexpected server error.",
  });
});

// ---------- Start ----------

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Let's Focus Smart Planner Backend running on port ${PORT}`
  );
});