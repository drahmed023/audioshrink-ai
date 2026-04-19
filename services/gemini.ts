
import { GoogleGenAI } from "@google/genai";

// Analyze audio metadata using Gemini to provide compression suggestions
export async function analyzeAudioMetadata(fileName: string, fileSize: number, fileType: string): Promise<string> {
  try {
    // Initializing Gemini inside the function to ensure it uses the latest process.env.API_KEY
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `بصفتك خبير صوتيات، قم بتحليل هذا الملف الصوتي:
      الاسم: ${fileName}
      الحجم: ${(fileSize / (1024 * 1024)).toFixed(2)} ميجابايت
      النوع: ${fileType}
      
      اقترح أفضل إعدادات لضغط الملف مع الحفاظ على وضوح الكلام. هل تعتقد أن ضغطه ليكون بجودة 22 كيلو هرتز (أحادية) سيكون مناسباً؟ اجعل الرد قصيراً ومفيداً باللغة العربية.`,
    });
    return response.text || "لا يمكن تحليل الملف حالياً.";
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return "حدث خطأ أثناء محاولة تحليل الملف ذكياً.";
  }
}
