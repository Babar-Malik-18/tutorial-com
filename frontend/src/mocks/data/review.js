/**
 * FICTIONAL content-review submissions (SRS M3-FE-2 to M3-FE-5).
 * Status vocabulary: Draft, Submitted, WithChecker, AwaitingAdmin, Published,
 * Rejected. The Checker recommends and the Admin decides (working assumption D3).
 */
export const contentCheckers = [
  { id: "u-checker", name: "Demo Content Checker" },
  { id: "c-farah", name: "Farah Iqbal" },
];

const base = { checkerId: null, recommendation: null, checkerComments: null, reviewedAt: null, adminNote: null, decidedAt: null };

export const submissions = [
  { ...base, id: "sub-101", title: "C++ Move Semantics Explained", type: "Video", tutorId: "t-wei-zhang", categoryId: "cpp", submittedAt: "2026-12-05T09:30:00Z", status: "Submitted", durationSec: 1260, description: "Rvalue references, std::move and when the compiler moves for you, with benchmarks." },
  { ...base, id: "sub-102", title: "Building REST APIs with Express", type: "Course", tutorId: "t-sara-khan", categoryId: "javascript", submittedAt: "2026-12-04T14:10:00Z", status: "Submitted", durationSec: 21600, description: "Routing, middleware, validation and error handling for a production-style Express 5 API." },
  { ...base, id: "sub-103", title: "Python Testing with pytest", type: "Course", sections: [{ title: "Getting started", lessons: [{ title: "Your first test" }, { title: "Fixtures" }] }], tutorId: "t-alan-smith", categoryId: "python", submittedAt: "2026-12-03T11:00:00Z", status: "WithChecker", checkerId: "u-checker", durationSec: 14400, description: "Fixtures, parametrised tests, mocking and coverage for real Python projects." },
  { ...base, id: "sub-104", title: "Generics in Java", type: "Video", tutorId: "t-wei-zhang", categoryId: "java", submittedAt: "2026-12-02T16:45:00Z", status: "WithChecker", checkerId: "u-checker", durationSec: 1980, description: "Type parameters, bounded wildcards and type erasure explained with collection examples." },
  { ...base, id: "sub-105", title: "Async Patterns in C#", type: "Course", tutorId: "t-ananya-rao", categoryId: "csharp", submittedAt: "2026-12-01T08:20:00Z", status: "AwaitingAdmin", checkerId: "c-farah", recommendation: "Approve", checkerComments: "Accurate and well structured. Code samples compile and match the narration.", reviewedAt: "2026-12-06T10:00:00Z", durationSec: 18000, description: "async/await, Task combinators and cancellation in modern .NET." },
  { ...base, id: "sub-106", title: "PHP Sessions Deep Dive", type: "Video", tutorId: "t-ananya-rao", categoryId: "php", submittedAt: "2026-11-29T10:05:00Z", status: "AwaitingAdmin", checkerId: "u-checker", recommendation: "Reject", checkerComments: "Session fixation advice is outdated; audio is unclear between 04:10 and 06:30.", reviewedAt: "2026-12-05T15:20:00Z", durationSec: 1500, description: "How PHP sessions work, storage handlers and common security pitfalls." },
  { ...base, id: "sub-107", title: "Python for Data Analysis with Pandas", type: "Course", tutorId: "t-alan-smith", categoryId: "python", submittedAt: "2026-11-10T12:00:00Z", status: "Published", checkerId: "c-farah", recommendation: "Approve", checkerComments: "Clear and accurate.", reviewedAt: "2026-11-14T09:00:00Z", decidedAt: "2026-11-15T09:00:00Z", durationSec: 25200, description: "DataFrames, cleaning, grouping and visualisation with pandas." },
  { ...base, id: "sub-108", title: "C++ Smart Pointers", type: "Video", tutorId: "t-wei-zhang", categoryId: "cpp", submittedAt: "2026-11-08T15:30:00Z", status: "Rejected", checkerId: "u-checker", recommendation: "Reject", checkerComments: "unique_ptr example leaks in the second demo.", reviewedAt: "2026-11-12T11:00:00Z", adminNote: "Please fix the leaking example and resubmit.", decidedAt: "2026-11-13T08:30:00Z", durationSec: 1320, description: "unique_ptr, shared_ptr and weak_ptr with ownership diagrams." },
];
