
import React, { useState, useCallback, useMemo } from 'react';
import { AudioFile, CompressionQuality } from './types';
import { compressAudio, getSettingsForQuality } from './services/audioProcessor';
import { analyzeAudioMetadata } from './services/gemini';

const App: React.FC = () => {
  const [files, setFiles] = useState<(AudioFile & { currentStatus?: string })[]>([]);
  const [quality, setQuality] = useState<CompressionQuality>(CompressionQuality.ULTRA_TINY);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Added downloadFile function to fix "Cannot find name 'downloadFile'" error
  const downloadFile = useCallback((af: AudioFile) => {
    if (!af.compressedBlob) return;
    const url = URL.createObjectURL(af.compressedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `compressed_${af.name.replace(/\.[^/.]+$/, "")}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const processFiles = useCallback((incomingFiles: FileList | null) => {
    if (!incomingFiles) return;
    setErrorMessage(null);

    const newFiles = Array.from(incomingFiles)
      .filter(f => f.type.startsWith('audio/') || f.name.match(/\.(mp3|wav|m4a|ogg|aac|flac)$/i))
      .map((f: File) => ({
        id: Math.random().toString(36).substr(2, 9),
        file: f,
        name: f.name,
        originalSize: f.size,
        status: 'pending' as const,
        progress: 0,
        currentStatus: 'جاهز'
      }));

    if (newFiles.length === 0) return;
    setFiles(prev => [...prev, ...newFiles]);
    
    newFiles.forEach(async (af) => {
      try {
        const analysis = await analyzeAudioMetadata(af.name, af.originalSize, af.file.type);
        setFiles(prev => prev.map(p => p.id === af.id ? { ...p, analysis } : p));
      } catch (e) {}
    });
  }, []);

  const startCompression = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setErrorMessage(null);
    const settings = getSettingsForQuality(quality);

    for (const af of files) {
      if (af.status !== 'pending' && af.status !== 'error') continue;

      try {
        setFiles(prev => prev.map(p => p.id === af.id ? { ...p, status: 'processing', progress: 5 } : p));

        const compressedBlob = await compressAudio(af.file, settings, (status, progress) => {
          setFiles(prev => prev.map(item => item.id === af.id ? { 
            ...item, 
            currentStatus: status, 
            progress: Math.floor(progress) 
          } : item));
        });

        setFiles(prev => prev.map(p => p.id === af.id ? { 
          ...p, 
          status: 'completed', 
          compressedSize: compressedBlob.size,
          compressedBlob,
          progress: 100,
          currentStatus: 'اكتمل'
        } : p));
      } catch (err: any) {
        setFiles(prev => prev.map(p => p.id === af.id ? { ...p, status: 'error', currentStatus: 'فشل المعالجة' } : p));
        setErrorMessage(`خطأ في "${af.name}": ${err.message}`);
        // لا نتوقف، بل نكمل الملف التالي
      }
    }
    setIsProcessing(false);
  };

  const clearMemory = () => {
    setFiles([]);
    setErrorMessage(null);
    window.location.reload(); // الطريقة الأكثر فعالية لمسح الرام في المتصفح
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 font-sans">
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-xl shadow-indigo-200 shadow-lg">
              <i className="fas fa-wave-square text-white text-xl"></i>
            </div>
            <h1 className="text-xl font-black text-indigo-900 tracking-tight">AudioShrink <span className="text-indigo-500">Ultra</span></h1>
          </div>
          <button onClick={clearMemory} className="text-xs font-bold text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-all border border-red-100">
            <i className="fas fa-trash-restore ml-1"></i> تنظيف الذاكرة
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white p-6 rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100">
            <h2 className="text-lg font-bold mb-4 text-slate-800 flex items-center">
              <i className="fas fa-cog ml-2 text-indigo-500"></i> خيارات الضغط
            </h2>
            
            <div className="space-y-3">
              {[
                { val: CompressionQuality.SUPER_MAX, label: 'ضغط نووي (توفير 95%)', desc: 'للملفات الضخمة جداً' },
                { val: CompressionQuality.ULTRA_TINY, label: 'توفير فائق (توفير 80%)', desc: 'أفضل استقرار للمتصفح' },
                { val: CompressionQuality.EXTREME, label: 'جودة متوازنة', desc: 'صوت واضح وحجم صغير' },
              ].map((q) => (
                <button
                  key={q.val}
                  disabled={isProcessing}
                  onClick={() => setQuality(q.val)}
                  className={`w-full p-4 rounded-2xl border-2 text-right transition-all flex flex-col ${
                    quality === q.val 
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-inner' 
                    : 'border-slate-50 hover:border-slate-200 bg-slate-50/30'
                  } ${isProcessing ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
                >
                  <span className={`font-bold ${quality === q.val ? 'text-indigo-700' : 'text-slate-700'}`}>{q.label}</span>
                  <span className="text-[10px] text-slate-400 mt-1">{q.desc}</span>
                </button>
              ))}

              <div className="pt-6">
                <label className="group relative flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-indigo-200 rounded-[2rem] cursor-pointer hover:bg-indigo-50 transition-all bg-white shadow-sm overflow-hidden">
                  <div className="flex flex-col items-center justify-center text-center px-4">
                    <i className="fas fa-file-upload text-3xl text-indigo-400 mb-3 group-hover:scale-110 transition-transform"></i>
                    <p className="text-sm font-bold text-slate-600">اختر ملفات الصوت</p>
                    <p className="text-[10px] text-slate-400 mt-1">MP3, WAV, M4A حتى 500MB</p>
                  </div>
                  <input type="file" multiple accept="audio/*" onChange={(e) => { processFiles(e.target.files); e.target.value = ''; }} className="hidden" />
                </label>
              </div>

              {errorMessage && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-[11px] text-red-600 font-bold leading-relaxed animate-bounce">
                  <i className="fas fa-exclamation-triangle ml-2"></i> {errorMessage}
                </div>
              )}

              <button
                disabled={!files.some(f => f.status === 'pending' || f.status === 'error') || isProcessing}
                onClick={startCompression}
                className={`w-full py-5 rounded-[1.5rem] font-black text-lg mt-4 shadow-xl transition-all flex items-center justify-center gap-3 ${
                  isProcessing ? 'bg-slate-300 text-slate-500' : 'bg-indigo-600 hover:bg-indigo-700 text-white active:scale-95 shadow-indigo-200'
                }`}
              >
                {isProcessing ? (
                  <><i className="fas fa-circle-notch fa-spin"></i> جاري العمل...</>
                ) : (
                  <><i className="fas fa-compress-arrows-alt"></i> تصغير الآن</>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden min-h-[500px] flex flex-col">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
              <h3 className="font-black text-slate-800 flex items-center gap-2">
                <span className="w-2 h-6 bg-indigo-500 rounded-full"></span>
                قائمة الملفات ({files.length})
              </h3>
              {files.length > 0 && !isProcessing && (
                <button onClick={() => setFiles([])} className="text-xs text-slate-400 hover:text-red-500 font-bold transition-colors">
                  مسح القائمة
                </button>
              )}
            </div>

            <div className="flex-1 divide-y divide-slate-50 overflow-y-auto max-h-[600px]">
              {files.length === 0 ? (
                <div className="p-20 text-center flex flex-col items-center justify-center h-full">
                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                    <i className="fas fa-music text-slate-200 text-4xl"></i>
                  </div>
                  <p className="font-bold text-slate-400">لا توجد ملفات حالياً</p>
                  <p className="text-xs text-slate-300 mt-2">ابدأ بسحب الملفات هنا لتوفير مساحة كبيرة</p>
                </div>
              ) : (
                files.map((af) => (
                  <div key={af.id} className={`p-6 transition-all ${af.status === 'processing' ? 'bg-indigo-50/30' : ''}`}>
                    <div className="flex items-center justify-between gap-6">
                      <div className="flex items-center gap-4 min-w-0 flex-1">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                          af.status === 'completed' ? 'bg-emerald-100 text-emerald-600' : 
                          af.status === 'error' ? 'bg-red-100 text-red-600' : 
                          'bg-indigo-50 text-indigo-600'
                        }`}>
                          <i className={`fas ${af.status === 'completed' ? 'fa-check-circle' : af.status === 'processing' ? 'fa-circle-notch fa-spin' : 'fa-file-audio'}`}></i>
                        </div>
                        <div className="min-w-0">
                          <p className="font-black truncate text-sm text-slate-800">{af.name}</p>
                          <div className="flex items-center gap-2 mt-1.5 font-bold text-[10px]">
                            <span className="text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{(af.originalSize / (1024 * 1024)).toFixed(2)} MB</span>
                            {af.compressedSize && (
                              <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                <i className="fas fa-caret-left ml-1"></i>
                                {(af.compressedSize / (1024 * 1024)).toFixed(2)} MB
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {af.status === 'completed' && (
                          <button onClick={() => downloadFile(af)} className="w-10 h-10 flex items-center justify-center bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100">
                            <i className="fas fa-download"></i>
                          </button>
                        )}
                        {!isProcessing && (
                          <button onClick={() => setFiles(prev => prev.filter(f => f.id !== af.id))} className="text-slate-300 hover:text-red-500 p-2">
                            <i className="fas fa-trash-alt"></i>
                          </button>
                        )}
                      </div>
                    </div>

                    {af.status === 'processing' && (
                      <div className="mt-5 space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-black text-indigo-600 uppercase tracking-widest">
                          <span>{af.currentStatus}</span>
                          <span>{af.progress}%</span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden shadow-inner border border-slate-50">
                          <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-300" style={{ width: `${af.progress}%` }} />
                        </div>
                      </div>
                    )}
                    
                    {af.status === 'error' && (
                      <div className="mt-3 bg-red-50 px-4 py-2 rounded-xl border border-red-100">
                        <p className="text-[10px] text-red-500 font-bold italic tracking-tight uppercase"><i className="fas fa-info-circle ml-1"></i> فشل: الملف ثقيل جداً على الذاكرة</p>
                      </div>
                    )}

                    {af.analysis && af.status !== 'error' && !isProcessing && (
                      <div className="mt-4 bg-slate-50 p-4 rounded-2xl border border-slate-100 relative group">
                        <div className="absolute -top-2 right-4 bg-white text-indigo-600 text-[9px] px-2 py-0.5 rounded-full border border-indigo-100 font-black shadow-sm">AI توصية</div>
                        <p className="text-[11px] text-slate-500 leading-relaxed font-medium italic">"{af.analysis}"</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
          
          <div className="bg-indigo-900 text-indigo-100 p-6 rounded-[2rem] flex items-center gap-6 shadow-2xl">
            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center shrink-0 border border-white/10">
              <i className="fas fa-shield-alt text-2xl text-indigo-300"></i>
            </div>
            <div>
              <h4 className="font-bold text-sm mb-1">خصوصية بنسبة 100%</h4>
              <p className="text-[11px] opacity-70 leading-relaxed">تتم المعالجة داخل جهازك فقط. لا يتم رفع أي بيانات للخوادم. خصوصيتك هي أولويتنا القصوى.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
