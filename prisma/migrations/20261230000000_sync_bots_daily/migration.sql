-- AlterTable
ALTER TABLE "User" ADD COLUMN     "historyClearedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Race" ADD COLUMN     "bots" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "TestResult" (
    "userId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "day" TEXT NOT NULL,
    "configKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "wpm" DOUBLE PRECISION NOT NULL,
    "raw" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION NOT NULL,
    "consistency" DOUBLE PRECISION NOT NULL,
    "duration" DOUBLE PRECISION NOT NULL,
    "chars" JSONB NOT NULL,
    "keys" JSONB,
    "savedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TestResult_pkey" PRIMARY KEY ("userId","id")
);

-- CreateTable
CREATE TABLE "DailyResult" (
    "day" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "wpm" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION NOT NULL,
    "achievedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyResult_pkey" PRIMARY KEY ("day","userId")
);

-- CreateIndex
CREATE INDEX "TestResult_userId_savedAt_idx" ON "TestResult"("userId", "savedAt");

-- CreateIndex
CREATE INDEX "TestResult_userId_date_idx" ON "TestResult"("userId", "date");

-- CreateIndex
CREATE INDEX "DailyResult_day_wpm_idx" ON "DailyResult"("day", "wpm");

-- AddForeignKey
ALTER TABLE "TestResult" ADD CONSTRAINT "TestResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyResult" ADD CONSTRAINT "DailyResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only this server may read these tables. See the first migration.
ALTER TABLE "TestResult" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DailyResult" ENABLE ROW LEVEL SECURITY;
