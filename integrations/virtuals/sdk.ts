import {
  GameFunction,
  ExecutableGameFunctionResponse,
  ExecutableGameFunctionStatus,
} from "@virtuals-protocol/game";
import { crowdzeroFunctions } from "./crowdzero";
/** Verified against GAME 0.1.14. Constructors and execute() run locally;
 * registering an agent with the platform is an independent account operation. */
export function createVirtualsSdkTools(
  baseUrl: string,
  fetcher: typeof fetch = fetch,
) {
  return crowdzeroFunctions(baseUrl, fetcher).map(
    (definition) =>
      new GameFunction({
        name: definition.name,
        description: definition.description,
        args: definition.args,
        executable: async (args) => {
          const supplied = Object.fromEntries(
            Object.entries(args).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          );
          const result = await definition.executable(supplied);
          return new ExecutableGameFunctionResponse(
            result.status === "done"
              ? ExecutableGameFunctionStatus.Done
              : ExecutableGameFunctionStatus.Failed,
            result.feedback,
          );
        },
      }),
  );
}
