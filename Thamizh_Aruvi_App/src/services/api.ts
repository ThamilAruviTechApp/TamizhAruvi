// This file just provides backward compatibility for the existing proxy architecture code
// These functions are wrappers

import mqttProvider, { MqttStatus, StageCommand } from "./mqtt";

export const connect = async (): Promise<{ message: string }> => {
  return mqttProvider.connect();
};

export const disconnect = async (): Promise<{ message: string }> => {
  return mqttProvider.disconnect();
};

export const publish = async (
  topic: string,
  message: string,
): Promise<{ message: string }> => {
  return mqttProvider.publish(topic, message);
};

export const publishStageCommand = async (
  command: StageCommand,
): Promise<{ message: string }> => {
  return mqttProvider.publishStageCommand(command);
};

export const getStatus = async (): Promise<{
  status: MqttStatus;
  activeUsers?: string[];
}> => {
  return { status: mqttProvider.currentStatus };
};

export const addStatusListener = (
  listener: (status: MqttStatus) => void,
): (() => void) => {
  return mqttProvider.addStatusListener(listener);
};

export const subscribe = (
  topic: string,
  listener: (topic: string, message: string) => void,
): (() => void) => {
  return mqttProvider.subscribe(topic, listener);
};
