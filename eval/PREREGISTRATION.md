# What we expect, written down before running the evaluation

Committed before `npm run eval` was first run on these items (see git history).

**H1 - human-like pattern.** Miller & Nicely (1955) found that people in white noise lose
*place of articulation* (pin/tin) long before *voicing* (pin/bin) or *nasality* (bat/mat).
If our AI listener is a useful stand-in for ears, its forced-choice error rate on
place pairs should be higher than on voicing pairs and on nasality pairs.

**H2 - teens and tens.** Error on thirteen/thirty-type pairs should rise as the
signal-to-noise ratio falls.

**H3 - fixes.** On messages the rules were not tuned on, the suggested rewording should
lower the AI listener's miss probability more often than it raises it. The re-test uses
noise seeds that were not used to make the diagnosis.

**H4 - a second, different ear.** Words Earproof marks as risky should be mistranscribed
by an unrelated recogniser (Moonshine tiny) more often than words it marks as clear.

Settings fixed in advance: SNRs 6, 0 and -6 dB white noise for H1/H2; voices af_heart,
am_michael, bf_emma; 2 noise seeds; carrier sentence "Please write the word ___ now."
Whatever comes out is reported, including failures.
