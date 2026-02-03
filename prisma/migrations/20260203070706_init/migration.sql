-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cookies" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "cookieStatus" TEXT,
    "cookieStatusMessage" TEXT,
    "scrapeCount" INTEGER NOT NULL DEFAULT 0,
    "dailyLimit" INTEGER NOT NULL DEFAULT 50,
    "lastResetDate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsed" TIMESTAMP(3),

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchConfig" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "maxPosts" INTEGER NOT NULL DEFAULT 10,
    "minFaves" INTEGER NOT NULL DEFAULT 0,
    "minRetweets" INTEGER NOT NULL DEFAULT 0,
    "minEngagement" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapedPost" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3),
    "scrapedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "translatedText" TEXT,
    "aiAnalysis" JSONB,
    "qualityScore" INTEGER,
    "discordSent" BOOLEAN NOT NULL DEFAULT false,
    "discordSentDate" TIMESTAMP(3),
    "searchConfigId" TEXT,

    CONSTRAINT "ScrapedPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScrapedPost_postId_key" ON "ScrapedPost"("postId");

-- AddForeignKey
ALTER TABLE "ScrapedPost" ADD CONSTRAINT "ScrapedPost_searchConfigId_fkey" FOREIGN KEY ("searchConfigId") REFERENCES "SearchConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;
