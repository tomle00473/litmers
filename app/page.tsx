import { prisma } from "@/lib/prisma";

type ConnectionStatus = {
  success: boolean;
  message: string;
};

async function checkDatabaseConnection(): Promise<ConnectionStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      success: true,
      message: "Successfully connected to the database via Prisma.",
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error while connecting to the database.";

    return {
      success: false,
      message,
    };
  }
}

export default async function Home() {
  const connectionStatus = await checkDatabaseConnection();

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 font-sans dark:bg-black">
      <main className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white px-8 py-10 text-center shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="text-2xl font-semibold text-black dark:text-white">
          Prisma Database Check
        </h1>
        <p className="mt-4 text-base text-zinc-600 dark:text-zinc-400">
          This page runs a minimal query through `lib/prisma.ts` and reports whether
          the connection worked.
        </p>

        <div
          className={`mt-8 rounded-xl border px-6 py-5 text-left ${
            connectionStatus.success
              ? "border-green-200 bg-green-50 text-green-900 dark:border-green-900/40 dark:bg-green-900/20 dark:text-green-100"
              : "border-red-200 bg-red-50 text-red-900 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-100"
          }`}
        >
          <p className="text-lg font-medium">
            {connectionStatus.success ? "Connection successful" : "Connection failed"}
          </p>
          <p className="mt-2 text-sm opacity-90">{connectionStatus.message}</p>
        </div>
      </main>
    </div>
  );
}
