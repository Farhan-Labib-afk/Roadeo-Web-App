declare module '@anthropic-ai/sdk' {
  export default class Anthropic {
    constructor(config: { apiKey: string });

    messages: {
      create(input: {
        model: string;
        max_tokens: number;
        messages: Array<{
          role: 'user';
          content: string;
        }>;
      }): Promise<{
        content: Array<{
          type: string;
          text?: string;
        }>;
      }>;
    };
  }
}
