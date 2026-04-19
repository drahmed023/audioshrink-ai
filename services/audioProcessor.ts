
import { CompressionSettings, CompressionQuality } from '../types';

export const getSettingsForQuality = (quality: CompressionQuality): CompressionSettings => {
  switch (quality) {
    case CompressionQuality.SUPER_MAX:
      return { quality, sampleRate: 8000, channels: 1, bitDepth: 8 };
    case CompressionQuality.ULTRA_TINY:
      return { quality, sampleRate: 8000, channels: 1, bitDepth: 8 };
    case CompressionQuality.EXTREME:
      return { quality, sampleRate: 11025, channels: 1, bitDepth: 16 };
    case CompressionQuality.LOW:
      return { quality, sampleRate: 16000, channels: 1, bitDepth: 16 };
    case CompressionQuality.MEDIUM:
      return { quality, sampleRate: 22050, channels: 1, bitDepth: 16 };
    case CompressionQuality.HIGH:
      return { quality, sampleRate: 32000, channels: 1, bitDepth: 16 };
    default:
      return { quality, sampleRate: 22050, channels: 1, bitDepth: 16 };
  }
};

export async function compressAudio(
  file: File, 
  settings: CompressionSettings, 
  onStatusUpdate: (status: string, progress: number) => void
): Promise<Blob> {
  let audioContext: AudioContext | null = new (window.AudioContext || (window as any).webkitAudioContext)();
  
  try {
    onStatusUpdate("جاري قراءة الملف...", 5);
    const arrayBuffer = await file.arrayBuffer();
    
    onStatusUpdate("جاري فك تشفير الصوت (مرحلة ثقيلة)...", 15);
    // فك التشفير هو أكثر مرحلة تستهلك رام
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer).catch(e => {
      throw new Error("فشل فك التشفير: الملف كبير جداً على ذاكرة المتصفح أو الصيغة غير مدعومة.");
    });

    onStatusUpdate("جاري إعادة المعالجة (Rendering)...", 40);
    const { sampleRate, channels, bitDepth } = settings;
    const OfflineAudioContextClass = window.OfflineAudioContext || (window as any).webkitOfflineAudioContext;
    const offlineContext = new OfflineAudioContextClass(
      channels,
      Math.ceil(audioBuffer.duration * sampleRate),
      sampleRate
    );

    const source = offlineContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(offlineContext.destination);
    source.start();

    const renderedBuffer = await offlineContext.startRendering();
    
    // تحرير الذاكرة فوراً
    source.disconnect();
    (source as any).buffer = null;

    onStatusUpdate("جاري تحويل البيانات إلى ملف مضغوط...", 60);
    const blob = await audioBufferToWavAsync(renderedBuffer, bitDepth, (p) => {
      onStatusUpdate("جاري التشفير النهائي...", 60 + (p * 0.35));
    });

    onStatusUpdate("اكتمل بنجاح!", 100);
    return blob;
  } catch (error: any) {
    console.error("Audio Processing Error:", error);
    throw error;
  } finally {
    if (audioContext && audioContext.state !== 'closed') {
      await audioContext.close();
      audioContext = null;
    }
  }
}

async function audioBufferToWavAsync(
  buffer: AudioBuffer, 
  bitDepth: 8 | 16,
  onInternalProgress: (p: number) => void
): Promise<Blob> {
  const numOfChan = buffer.numberOfChannels;
  const bytesPerSample = bitDepth / 8;
  const samplesCount = buffer.length;
  const dataSize = samplesCount * numOfChan * bytesPerSample;
  const length = dataSize + 44;
  
  // فحص إمكانية تخصيص الذاكرة
  let outBuffer: ArrayBuffer;
  try {
    outBuffer = new ArrayBuffer(length);
  } catch (e) {
    throw new Error("ذاكرة المتصفح لا تسمح بإنشاء ملف بهذا الحجم. حاول تقليل الجودة.");
  }

  const view = new DataView(outBuffer);
  const channels: Float32Array[] = [];
  for (let i = 0; i < numOfChan; i++) {
    channels.push(buffer.getChannelData(i));
  }

  let pos = 0;
  const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };
  const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };

  // WAV Header
  setUint32(0x46464952); setUint32(length - 8); setUint32(0x45564157);
  setUint32(0x20746d66); setUint32(16); setUint16(1); setUint16(numOfChan);
  setUint32(buffer.sampleRate); setUint32(buffer.sampleRate * bytesPerSample * numOfChan);
  setUint16(numOfChan * bytesPerSample); setUint16(bitDepth);
  setUint32(0x61746164); setUint32(dataSize);

  const chunkSize = 64000; 
  let offset = 0;

  return new Promise((resolve) => {
    const processChunk = () => {
      const end = Math.min(offset + chunkSize, samplesCount);
      
      for (; offset < end; offset++) {
        for (let i = 0; i < numOfChan; i++) {
          let sample = Math.max(-1, Math.min(1, channels[i][offset]));
          if (bitDepth === 16) {
            sample = (sample < 0 ? sample * 0x8000 : sample * 0x7FFF) | 0;
            view.setInt16(pos, sample, true);
          } else {
            sample = ((sample + 1) * 127.5) | 0;
            view.setUint8(pos, sample);
          }
          pos += bytesPerSample;
        }
      }

      onInternalProgress((offset / samplesCount) * 100);

      if (offset < samplesCount) {
        // استخدام requestAnimationFrame أفضل لتحديث الواجهة بسلاسة من setTimeout
        requestAnimationFrame(processChunk);
      } else {
        // تنظيف المصفوفات من الذاكرة
        channels.length = 0;
        resolve(new Blob([outBuffer], { type: "audio/wav" }));
      }
    };

    processChunk();
  });
}
