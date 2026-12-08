// Official weighted length. A URL is 23. CJK characters are 2. Emoji use twitter-text's parser.
import twitter from "twitter-text";

export function measure(text) {
  const parsed = twitter.parseTweet(String(text ?? ""));
  const length = parsed.weightedLength;
  const over = Math.max(0, length - 280);
  return {
    length,
    over,
    // Empty is not "over", but it is not a post either. Callers check emptiness.
    fits: parsed.valid === true && length <= 280,
  };
}
