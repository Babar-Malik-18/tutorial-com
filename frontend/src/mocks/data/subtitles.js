/**
 * FICTIONAL sample subtitles for frontend development (SRS M7-FE-1, M7-FE-5).
 * The same six sentences are shown for every lesson and spread across its
 * length; real per-video subtitles and machine translation arrive with the
 * language service in Phase 5. Languages follow working assumption D8.
 */
export const SUBTITLE_LANGUAGES = [
  { code: "en", label: "English", dir: "ltr" },
  { code: "ur", label: "اردو (Urdu)", dir: "rtl" },
  { code: "hi", label: "हिन्दी (Hindi)", dir: "ltr" },
  { code: "bn", label: "বাংলা (Bengali)", dir: "ltr" },
  { code: "zh", label: "简体中文 (Chinese)", dir: "ltr" },
];

export const SAMPLE_CUES = [
  { en: "Welcome to this lesson.", ur: "اس سبق میں خوش آمدید۔", hi: "इस पाठ में आपका स्वागत है।", bn: "এই পাঠে আপনাকে স্বাগতম।", zh: "欢迎来到本课。" },
  { en: "A variable stores a value that your program can use later.", ur: "متغیر ایک قدر محفوظ کرتا ہے جسے آپ کا پروگرام بعد میں استعمال کر سکتا ہے۔", hi: "वेरिएबल एक मान संग्रहीत करता है जिसे आपका प्रोग्राम बाद में उपयोग कर सकता है।", bn: "ভেরিয়েবল একটি মান সংরক্ষণ করে যা আপনার প্রোগ্রাম পরে ব্যবহার করতে পারে।", zh: "变量用于存储程序稍后可以使用的值。" },
  { en: "A function groups steps so you can reuse them.", ur: "فنکشن کئی مراحل کو جمع کرتا ہے تاکہ آپ انہیں دوبارہ استعمال کر سکیں۔", hi: "फ़ंक्शन कई चरणों को एक साथ रखता है ताकि आप उन्हें दोबारा उपयोग कर सकें।", bn: "ফাংশন কয়েকটি ধাপ একসাথে রাখে যাতে আপনি সেগুলো আবার ব্যবহার করতে পারেন।", zh: "函数把多个步骤组合在一起，方便重复使用。" },
  { en: "A loop repeats an action until a condition is met.", ur: "لوپ کسی عمل کو اس وقت تک دہراتا ہے جب تک شرط پوری نہ ہو جائے۔", hi: "लूप किसी कार्य को तब तक दोहराता है जब तक शर्त पूरी न हो जाए।", bn: "লুপ একটি কাজ বারবার করে যতক্ষণ না শর্ত পূরণ হয়।", zh: "循环会重复执行某个操作，直到满足条件。" },
  { en: "Try changing the example and run it again.", ur: "مثال میں تبدیلی کریں اور اسے دوبارہ چلائیں۔", hi: "उदाहरण बदलकर उसे फिर से चलाकर देखें।", bn: "উদাহরণটি পরিবর্তন করে আবার চালিয়ে দেখুন।", zh: "试着修改示例，然后再运行一次。" },
  { en: "In the next lesson, we will build on these ideas.", ur: "اگلے سبق میں ہم انہی خیالات پر آگے بڑھیں گے۔", hi: "अगले पाठ में हम इन्हीं विचारों को आगे बढ़ाएँगे।", bn: "পরের পাঠে আমরা এই ধারণাগুলোর উপর ভিত্তি করে এগোব।", zh: "下一课我们将在这些概念的基础上继续。" },
];
