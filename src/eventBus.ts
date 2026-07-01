import Phaser from 'phaser';

/** Shared event bus for communication between Phaser scenes and DOM UI. */
export const eventBus = new Phaser.Events.EventEmitter();
