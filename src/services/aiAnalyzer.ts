import AsyncStorage from '@react-native-async-storage/async-storage';
import { MqttTopics } from '../utils/topics';
import { mqttService, MqttConnectionConfig } from './mqttService';

export interface SystemConfiguration {
  mqttBroker: MqttConnectionConfig | null;
  deviceStates: {
    lamps: Array<{ id: number; isOn: boolean; lastUpdate: string }>;
    backstageLeds: { isOn: boolean; brightness: number; pattern: string; lastUpdate: string };
    motor: { speed: number; direction: string; isRunning: boolean; lastUpdate: string };
    photoBooth: { isOn: boolean; brightness: number; pattern: string; lastUpdate: string };
  };
  connectionHistory: Array<{ timestamp: string; status: string; duration?: number }>;
  errorHistory: Array<{ timestamp: string; error: string; component: string }>;
}

export interface AnalysisResult {
  overallHealth: 'healthy' | 'warning' | 'critical';
  affectedComponents: string[];
  potentialIssues: Array<{
    severity: 'low' | 'medium' | 'high';
    component: string;
    issue: string;
    recommendation: string;
  }>;
  performanceMetrics: {
    mqttLatency: number;
    connectionStability: number;
    deviceResponseTime: number;
  };
  incidentReport: string;
}

export interface IncidentContext {
  userDescription: string;
  timestamp: string;
  activeDevices: string[];
  recentErrors: string[];
  systemState: SystemConfiguration;
}

export class AIAnalyzer {
  private static instance: AIAnalyzer;
  private analysisHistory: AnalysisResult[] = [];
  private maxHistorySize = 10;

  private constructor() {}

  static getInstance(): AIAnalyzer {
    if (!AIAnalyzer.instance) {
      AIAnalyzer.instance = new AIAnalyzer();
    }
    return AIAnalyzer.instance;
  }

  /**
   * Gather current system configuration and state
   */
  async gatherSystemConfiguration(): Promise<SystemConfiguration> {
    try {
      // Get MQTT configuration
      const mqttConfig = await mqttService.loadConfig();
      
      // Get stored device states (in a real app, these would come from actual device states)
      const deviceStates = await this.getStoredDeviceStates();
      
      // Get connection history
      const connectionHistory = await this.getConnectionHistory();
      
      // Get error history
      const errorHistory = await this.getErrorHistory();

      return {
        mqttBroker: mqttConfig,
        deviceStates,
        connectionHistory,
        errorHistory,
      };
    } catch (error) {
      console.error('Failed to gather system configuration:', error);
      throw error;
    }
  }

  /**
   * Analyze current system state and identify potential issues
   */
  async analyzeSystemHealth(config?: SystemConfiguration): Promise<AnalysisResult> {
    const systemConfig = config || await this.gatherSystemConfiguration();
    
    // Simulate AI analysis (in a real app, this would call an AI service)
    const analysis = this.performLocalAnalysis(systemConfig);
    
    // Store analysis in history
    this.addAnalysisToHistory(analysis);
    
    return analysis;
  }

  /**
   * Generate an incident report based on user description and system state
   */
  async generateIncidentReport(context: IncidentContext): Promise<string> {
    const analysis = await this.analyzeSystemHealth(context.systemState);
    
    const report = this.buildIncidentReport(context, analysis);
    
    // Store incident report
    await this.storeIncidentReport(context, report);
    
    return report;
  }

  /**
   * Send configuration and state data to AI service for analysis
   */
  async requestAIAnalysis(config: SystemConfiguration): Promise<AnalysisResult> {
    try {
      // In a real implementation, this would call an external AI service
      // For now, we'll use local analysis as a fallback
      const mockAIResponse = await this.simulateAIServiceCall(config);
      
      // Publish request to MQTT for external AI analyzer if available
      if (mqttService.getConnectionStatus() === 'connected') {
        await mqttService.publish(
          MqttTopics.AI_ANALYZER.REQUEST,
          {
            config,
            timestamp: new Date().toISOString(),
            requestId: this.generateRequestId(),
          }
        );
      }
      
      return mockAIResponse;
    } catch (error) {
      console.error('AI analysis request failed:', error);
      // Fallback to local analysis
      return this.performLocalAnalysis(config);
    }
  }

  /**
   * Get analysis history
   */
  getAnalysisHistory(): AnalysisResult[] {
    return [...this.analysisHistory];
  }

  /**
   * Clear analysis history
   */
  clearAnalysisHistory(): void {
    this.analysisHistory = [];
  }

  // Private methods

  private async getStoredDeviceStates() {
    try {
      const states = await AsyncStorage.getItem('device_states');
      return states ? JSON.parse(states) : {
        lamps: Array.from({ length: 5 }, (_, i) => ({
          id: i + 1,
          isOn: false,
          lastUpdate: new Date().toISOString(),
        })),
        backstageLeds: {
          isOn: false,
          brightness: 50,
          pattern: 'solid',
          lastUpdate: new Date().toISOString(),
        },
        motor: {
          speed: 0,
          direction: 'stop',
          isRunning: false,
          lastUpdate: new Date().toISOString(),
        },
        photoBooth: {
          isOn: false,
          brightness: 75,
          pattern: 'photo_solid',
          lastUpdate: new Date().toISOString(),
        },
      };
    } catch (error) {
      console.error('Failed to get stored device states:', error);
      return {};
    }
  }

  private async getConnectionHistory() {
    try {
      const history = await AsyncStorage.getItem('connection_history');
      return history ? JSON.parse(history) : [];
    } catch (error) {
      console.error('Failed to get connection history:', error);
      return [];
    }
  }

  private async getErrorHistory() {
    try {
      const history = await AsyncStorage.getItem('error_history');
      return history ? JSON.parse(history) : [];
    } catch (error) {
      console.error('Failed to get error history:', error);
      return [];
    }
  }

  private performLocalAnalysis(config: SystemConfiguration): AnalysisResult {
    const issues: AnalysisResult['potentialIssues'] = [];
    const affectedComponents: string[] = [];
    let overallHealth: AnalysisResult['overallHealth'] = 'healthy';

    // Analyze MQTT configuration
    if (!config.mqttBroker) {
      issues.push({
        severity: 'high',
        component: 'MQTT',
        issue: 'No MQTT broker configured',
        recommendation: 'Configure MQTT broker settings to enable device communication',
      });
      affectedComponents.push('MQTT');
      overallHealth = 'critical';
    }

    // Analyze device states
    const recentErrorCount = config.errorHistory.filter(
      error => new Date(error.timestamp) > new Date(Date.now() - 24 * 60 * 60 * 1000)
    ).length;

    if (recentErrorCount > 5) {
      issues.push({
        severity: 'medium',
        component: 'System',
        issue: `High error rate: ${recentErrorCount} errors in last 24 hours`,
        recommendation: 'Check network connectivity and device status',
      });
      affectedComponents.push('System');
      if (overallHealth === 'healthy') overallHealth = 'warning';
    }

    // Analyze connection stability
    const recentConnections = config.connectionHistory.filter(
      conn => new Date(conn.timestamp) > new Date(Date.now() - 60 * 60 * 1000)
    );

    const disconnections = recentConnections.filter(conn => conn.status === 'disconnected');
    if (disconnections.length > 3) {
      issues.push({
        severity: 'medium',
        component: 'MQTT',
        issue: 'Frequent disconnections detected',
        recommendation: 'Check network stability and MQTT broker availability',
      });
      affectedComponents.push('MQTT');
      if (overallHealth === 'healthy') overallHealth = 'warning';
    }

    // Analyze device response times
    const staleDevices = this.findStaleDevices(config.deviceStates);
    if (staleDevices.length > 0) {
      issues.push({
        severity: 'medium',
        component: 'Devices',
        issue: `${staleDevices.length} devices have stale data`,
        recommendation: 'Check device connectivity and power status',
      });
      affectedComponents.push('Devices');
      if (overallHealth === 'healthy') overallHealth = 'warning';
    }

    return {
      overallHealth,
      affectedComponents: [...new Set(affectedComponents)],
      potentialIssues: issues,
      performanceMetrics: {
        mqttLatency: this.calculateMQTTLatency(config),
        connectionStability: this.calculateConnectionStability(config),
        deviceResponseTime: this.calculateDeviceResponseTime(config),
      },
      incidentReport: this.generateSimpleIncidentReport(issues, config),
    };
  }

  private findStaleDevices(deviceStates: any): string[] {
    const staleThreshold = 5 * 60 * 1000; // 5 minutes
    const now = new Date();
    const staleDevices: string[] = [];

    // Check lamp states
    if (deviceStates.lamps) {
      deviceStates.lamps.forEach((lamp: any) => {
        if (now.getTime() - new Date(lamp.lastUpdate).getTime() > staleThreshold) {
          staleDevices.push(`Lamp ${lamp.id}`);
        }
      });
    }

    // Check other devices
    ['backstageLeds', 'motor', 'photoBooth'].forEach(device => {
      if (deviceStates[device] && 
          now.getTime() - new Date(deviceStates[device].lastUpdate).getTime() > staleThreshold) {
        staleDevices.push(device);
      }
    });

    return staleDevices;
  }

  private calculateMQTTLatency(config: SystemConfiguration): number {
    // Mock calculation - in real app, measure actual latency
    const recentErrors = config.errorHistory.filter(
      error => new Date(error.timestamp) > new Date(Date.now() - 60 * 60 * 1000)
    );
    return Math.max(50, recentErrors.length * 10); // Base 50ms + 10ms per error
  }

  private calculateConnectionStability(config: SystemConfiguration): number {
    const recentConnections = config.connectionHistory.filter(
      conn => new Date(conn.timestamp) > new Date(Date.now() - 24 * 60 * 60 * 1000)
    );
    
    if (recentConnections.length === 0) return 100;
    
    const disconnections = recentConnections.filter(conn => conn.status === 'disconnected');
    return Math.max(0, 100 - (disconnections.length / recentConnections.length) * 100);
  }

  private calculateDeviceResponseTime(config: SystemConfiguration): number {
    // Mock calculation based on stale devices
    const staleDevices = this.findStaleDevices(config.deviceStates);
    return Math.max(100, staleDevices.length * 50); // Base 100ms + 50ms per stale device
  }

  private generateSimpleIncidentReport(issues: AnalysisResult['potentialIssues'], config: SystemConfiguration): string {
    if (issues.length === 0) {
      return 'System is operating normally. All components are functioning as expected.';
    }

    let report = 'System Analysis Report\n';
    report += `Generated: ${new Date().toLocaleString()}\n\n`;
    
    report += 'IDENTIFIED ISSUES:\n';
    issues.forEach((issue, index) => {
      report += `${index + 1}. [${issue.severity.toUpperCase()}] ${issue.component}: ${issue.issue}\n`;
      report += `   Recommendation: ${issue.recommendation}\n\n`;
    });

    return report;
  }

  private buildIncidentReport(context: IncidentContext, analysis: AnalysisResult): string {
    let report = 'INCIDENT REPORT\n';
    report += '================\n\n';
    
    report += `Timestamp: ${new Date(context.timestamp).toLocaleString()}\n`;
    report += `Reporter: Mobile App User\n\n`;
    
    report += 'INCIDENT DESCRIPTION:\n';
    report += `${context.userDescription}\n\n`;
    
    report += 'SYSTEM STATE AT TIME OF INCIDENT:\n';
    report += `- Active Devices: ${context.activeDevices.join(', ')}\n`;
    report += `- Recent Errors: ${context.recentErrors.length}\n`;
    report += `- System Health: ${analysis.overallHealth.toUpperCase()}\n\n`;
    
    if (analysis.potentialIssues.length > 0) {
      report += 'POTENTIAL CONTRIBUTING FACTORS:\n';
      analysis.potentialIssues.forEach((issue, index) => {
        report += `${index + 1}. ${issue.component}: ${issue.issue}\n`;
      });
      report += '\n';
    }
    
    report += 'RECOMMENDED ACTIONS:\n';
    analysis.potentialIssues.forEach((issue, index) => {
      report += `${index + 1}. ${issue.recommendation}\n`;
    });
    
    if (analysis.potentialIssues.length === 0) {
      report += '- No specific issues identified. Monitor system for patterns.\n';
      report += '- Check physical connections and power supply.\n';
      report += '- Verify network connectivity.\n';
    }
    
    return report;
  }

  private async simulateAIServiceCall(config: SystemConfiguration): Promise<AnalysisResult> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Return enhanced analysis with AI insights
    const localAnalysis = this.performLocalAnalysis(config);
    
    // Add AI-enhanced insights
    localAnalysis.potentialIssues.push({
      severity: 'low',
      component: 'Performance',
      issue: 'AI suggests optimizing device polling intervals',
      recommendation: 'Consider increasing polling intervals during low activity periods',
    });
    
    return localAnalysis;
  }

  private generateRequestId(): string {
    return `ai_req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private addAnalysisToHistory(analysis: AnalysisResult): void {
    this.analysisHistory.unshift(analysis);
    if (this.analysisHistory.length > this.maxHistorySize) {
      this.analysisHistory.pop();
    }
  }

  private async storeIncidentReport(context: IncidentContext, report: string): Promise<void> {
    try {
      const incidents = await AsyncStorage.getItem('incident_reports');
      const incidentList = incidents ? JSON.parse(incidents) : [];
      
      incidentList.unshift({
        timestamp: context.timestamp,
        description: context.userDescription,
        report,
      });
      
      // Keep only last 20 incidents
      if (incidentList.length > 20) {
        incidentList.splice(20);
      }
      
      await AsyncStorage.setItem('incident_reports', JSON.stringify(incidentList));
    } catch (error) {
      console.error('Failed to store incident report:', error);
    }
  }
}

// Export singleton instance
export const aiAnalyzer = AIAnalyzer.getInstance();