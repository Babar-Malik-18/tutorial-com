/**
 * FICTIONAL content-review submissions (SRS M3-FE-2 to M3-FE-5).
 * Status vocabulary: Draft, Submitted, WithChecker, AwaitingAdmin, Published,
 * Rejected. The Checker recommends and the Admin decides (working assumption D3).
 */
export const contentCheckers = [
  { id: "u-checker", name: "Demo Content Checker" },
  { id: "c-farah", name: "Farah Iqbal" },
];

export const submissions = [
  { id: "sub-101", title: "C++ Move Semantics Explained", type: "Video", tutorId: "t-wei-zhang", categoryId: "cpp", submittedAt: "2026-12-05T09:30:00Z", status: "Submitted", checkerId: null, recommendation: null },
  { id: "sub-102", title: "Building REST APIs with Express", type: "Course", tutorId: "t-sara-khan", categoryId: "javascript", submittedAt: "2026-12-04T14:10:00Z", status: "Submitted", checkerId: null, recommendation: null },
  { id: "sub-103", title: "Python Testing with pytest", type: "Course", tutorId: "t-alan-smith", categoryId: "python", submittedAt: "2026-12-03T11:00:00Z", status: "WithChecker", checkerId: "u-checker", recommendation: null },
  { id: "sub-104", title: "Generics in Java", type: "Video", tutorId: "t-wei-zhang", categoryId: "java", submittedAt: "2026-12-02T16:45:00Z", status: "WithChecker", checkerId: "u-checker", recommendation: null },
  { id: "sub-105", title: "Async Patterns in C#", type: "Course", tutorId: "t-ananya-rao", categoryId: "csharp", submittedAt: "2026-12-01T08:20:00Z", status: "AwaitingAdmin", checkerId: "c-farah", recommendation: "Approve" },
  { id: "sub-106", title: "PHP Sessions Deep Dive", type: "Video", tutorId: "t-ananya-rao", categoryId: "php", submittedAt: "2026-11-29T10:05:00Z", status: "AwaitingAdmin", checkerId: "u-checker", recommendation: "Reject" },
  { id: "sub-107", title: "Python for Data Analysis with Pandas", type: "Course", tutorId: "t-alan-smith", categoryId: "python", submittedAt: "2026-11-10T12:00:00Z", status: "Published", checkerId: "c-farah", recommendation: "Approve" },
  { id: "sub-108", title: "C++ Smart Pointers", type: "Video", tutorId: "t-wei-zhang", categoryId: "cpp", submittedAt: "2026-11-08T15:30:00Z", status: "Rejected", checkerId: "u-checker", recommendation: "Reject" },
];
