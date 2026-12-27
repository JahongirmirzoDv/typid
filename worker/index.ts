/**
 * Where Cloudflare starts. It takes every export of this file for something to
 * run, and refuses to start when one is not, so only the worker is exported.
 */
import { worker } from "./sync";

export default worker;
