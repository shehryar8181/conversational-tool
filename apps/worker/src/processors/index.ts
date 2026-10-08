/**
 * Worker process composition layer.
 * Job processors live in @project/queue — register additional processors there.
 */
export { createProcessorRegistry } from '@project/queue';
