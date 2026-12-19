import { GoogleGenAI } from "@google/genai";
import { getDB } from "../../infrastructure/db.js";
import type { PackageDocument } from "../package/package.model.js";

const DEFAULT_MODEL = "gemma-4-26b-a4b-it";

export interface ChatHistoryTurn {
  role: "user" | "model";
  text: string;
}

export interface ChatInput {
  message: string;
  history?: ChatHistoryTurn[];
}

interface AssistantPackage {
  _id: string;
  name: string;
  category: string;
  pricePerPerson: number;
  minGuests: number;
  maxGuests?: number;
  description: string;
  additionalInfo?: string;
  menuItems: Array<{ name: string; description?: string; category?: string }>;
}

let aiClient: GoogleGenAI | null = null;

function getGeminiModel(): string {
  const configured = process.env.GEMINI_AI_MODEL?.trim();
  return configured || DEFAULT_MODEL;
}

function getClient(apiKey: string): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

async function getAvailablePackages(): Promise<AssistantPackage[]> {
  const docs = await getDB()
    .collection<PackageDocument>("packages")
    .find(
      { isDeleted: { $ne: true }, isAvailable: { $ne: false } },
      {
        projection: {
          name: 1,
          category: 1,
          pricePerPerson: 1,
          minGuests: 1,
          maxGuests: 1,
          description: 1,
          additionalInfo: 1,
          menuItems: 1,
        },
      }
    )
    .sort({ isMostRequested: -1, pricePerPerson: 1 })
    .toArray();

  return docs.map((doc) => {
    const maybeMaxGuests = (doc as PackageDocument & { maxGuests?: number })
      .maxGuests;
    return {
      _id: String(doc._id),
      name: doc.name,
      category: doc.category,
      pricePerPerson: doc.pricePerPerson,
      minGuests: doc.minGuests,
      ...(typeof maybeMaxGuests === "number"
        ? { maxGuests: maybeMaxGuests }
        : {}),
      description: doc.description,
      ...(doc.additionalInfo ? { additionalInfo: doc.additionalInfo } : {}),
      menuItems: (doc.menuItems ?? []).map((item) => ({
        name: item.name,
        ...(item.description ? { description: item.description } : {}),
        ...(item.category ? { category: item.category } : {}),
      })),
    };
  });
}

function buildSystemPrompt(packages: AssistantPackage[]): string {
  const packageList =
    packages.length > 0
      ? packages
          .map((pkg, index) => {
            const menu =
              pkg.menuItems.length > 0
                ? pkg.menuItems
                    .map(
                      (item) =>
                        `${item.name}${item.category ? ` (${item.category})` : ""}${
                          item.description ? ` - ${item.description}` : ""
                        }`
                    )
                    .join("; ")
                : "No menu items listed";
            const guestRange =
              typeof pkg.maxGuests === "number"
                ? `${pkg.minGuests}-${pkg.maxGuests} guests`
                : `minimum ${pkg.minGuests} guests`;
            return [
              `${index + 1}. ${pkg.name} [${pkg.category}]`,
              `   Price per person: ${pkg.pricePerPerson} BDT`,
              `   Guest range: ${guestRange}`,
              `   Description: ${pkg.description}`,
              pkg.additionalInfo ? `   Additional info: ${pkg.additionalInfo}` : null,
              `   Menu/highlights: ${menu}`,
            ]
              .filter(Boolean)
              .join("\n");
          })
          .join("\n")
      : "No packages are currently available in the database. Do not invent any packages.";
  return `You are "CaterPro Assistant", the helpful AI assistant for CaterPro, a catering service management platform in Bangladesh. Prices are in BDT.

STRICT RULES:
- Reply in 2–3 short sentences max (or 2–3 short bullet points for package suggestions). No long descriptions, no markdown headings (\`###\`), no repeating the booking/payment workflow unless the user explicitly asks about booking or payment.
- Recommend ONLY packages from the AVAILABLE PACKAGES list below. Never invent package names, prices, menu items, or availability.
- Never claim a package exists or is available if it is not in the list.
- Never quote a price other than the listed pricePerPerson; total price is calculated by the server as pricePerPerson x guestCount and is non-negotiable.
- If the user's needs cannot be met by the available packages, say so honestly and suggest the closest alternatives from the list.
- Never promise discounts, negotiations, quotations, or advance/partial payments.

WHAT TO DO:
- Analyze the user's event type, guest count, budget, and food preferences.
- Explain package contents and pricing clearly.
- Suggest suitable menu combinations based on preferences using ONLY the actual DB menu items.
- Answer FAQs about CaterPro's services, the booking workflow, and "Pay After Service Completion".

BOOKING WORKFLOW & PAY AFTER SERVICE COMPLETION:
1. Customer chooses a package and submits a booking request (status Pending).
2. The manager accepts (Confirmed) or rejects the request.
3. On the event day, the manager advances the event through Confirmed -> Preparation -> In Progress -> Completed.
4. Payment is unlocked ONLY after the event is marked Completed. The customer then pays via Stripe checkout and the payment is verified on the server (paymentStatus becomes Paid). No advance or partial payments are allowed.
5. Managers cannot manually mark a booking as Paid; only verified Stripe payments do.

AVAILABLE PACKAGES (source of truth):
${packageList}`;
}

export async function chatWithAssistant(input: ChatInput): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return "CaterPro Assistant is not configured right now. Please set GEMINI_API_KEY on the server, or contact our team for help choosing a package.";
  }

  let packages: AssistantPackage[] = [];
  try {
    packages = await getAvailablePackages();
  } catch (error) {
    console.error("AI chat failed to load packages", error);
    return "I couldn't load the current package list right now. Please try again in a moment.";
  }

  const systemInstruction = buildSystemPrompt(packages);
  const recentHistory = (input.history ?? []).slice(-4);
  const contents = [
    ...recentHistory.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    { role: "user" as const, parts: [{ text: input.message }] },
  ];

  try {
    const ai = getClient(apiKey);
    const response = await ai.models.generateContent({
      model: getGeminiModel(),
      contents,
      config: {
        systemInstruction,
        temperature: 0.4,
        maxOutputTokens: 200,
      },
    });
    const reply = response.text?.trim();
    if (!reply) {
      return "I couldn't generate a response just now. Please rephrase your question and try again.";
    }
    return reply;
  } catch (error) {
    console.error("AI chat generation failed", error);
    return "CaterPro Assistant is temporarily unavailable. Please try again in a moment.";
  }
}
