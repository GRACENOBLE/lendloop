/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as automation from "../automation.js";
import type * as bookmarks from "../bookmarks.js";
import type * as crons from "../crons.js";
import type * as demo from "../demo.js";
import type * as demoCatalog from "../demoCatalog.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_automation from "../lib/automation.js";
import type * as lib_images from "../lib/images.js";
import type * as lib_lending from "../lib/lending.js";
import type * as lib_permissions from "../lib/permissions.js";
import type * as lib_signature from "../lib/signature.js";
import type * as loans from "../loans.js";
import type * as notifications from "../notifications.js";
import type * as seed from "../seed.js";
import type * as seedImages from "../seedImages.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  automation: typeof automation;
  bookmarks: typeof bookmarks;
  crons: typeof crons;
  demo: typeof demo;
  demoCatalog: typeof demoCatalog;
  files: typeof files;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/automation": typeof lib_automation;
  "lib/images": typeof lib_images;
  "lib/lending": typeof lib_lending;
  "lib/permissions": typeof lib_permissions;
  "lib/signature": typeof lib_signature;
  loans: typeof loans;
  notifications: typeof notifications;
  seed: typeof seed;
  seedImages: typeof seedImages;
  tools: typeof tools;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
