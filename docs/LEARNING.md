# Learning notes: decay-chains-bateman

A 2017 academic project: simulate the radon-222 decay chain with the Bateman equations. The 2019 code integrated the equations by hand and had bugs (wrong radon half-life, atoms appearing from nowhere); the 2026 refresh solves them three ways and makes the solvers check each other. After reading this you'll know how decay chains behave and what goes wrong when you put a textbook formula on a computer.

## Concept map

```mermaid
flowchart LR
  HL[Half-life T½] -->|λ = ln2 / T½| L[Decay constant λ]
  L --> ODE[Bateman ODEs<br/>dN/dt = A N]
  ODE --> CF[Closed form<br/>Bateman 1910]
  ODE --> EX[Matrix exponential<br/>exp A t]
  ODE --> RK[RK4 time stepping]
  CF -->|equal λ: ÷0<br/>early t: cancellation| EX
  RK -->|stiff: h λmax small| ST[Stiffness]
  CF --> EQ[Transient and secular<br/>equilibrium]
```

- **Half-life → decay constant**: `λ = ln 2 / T½`. [src/Nucleus.cpp#L13](../src/Nucleus.cpp#L13)
- **The chain as a linear ODE**: parent feeds child, everyone decays. [src/NumericalMethod.cpp#L11](../src/NumericalMethod.cpp#L11)
- **Closed form**, with its cancellation measure. [src/SolveBateman.cpp#L41](../src/SolveBateman.cpp#L41)
- **Matrix exponential**, scaling and squaring. [src/SolveBateman.cpp#L70](../src/SolveBateman.cpp#L70)
- **Picking a method**: when to trust the formula. [src/SolveBateman.cpp#L115](../src/SolveBateman.cpp#L115)
- **RK4 and stiffness**. [src/NumericalMethod.cpp#L26](../src/NumericalMethod.cpp#L26), step size in [src/main.cpp#L123](../src/main.cpp#L123)
- **Hand-computed checks**: [tests/test_bateman.cpp](../tests/test_bateman.cpp)

## Flashcards

<details>
<summary><b>Q:</b> Half-life vs decay constant vs mean life: how do they relate?</summary>

**A:** `N(t) = N0 e^(−λt)`. Half-life: `e^(−λT½) = 1/2`, so `λ = ln 2 / T½`. Mean life `τ = 1/λ ≈ 1.44 T½`. For Rn-222, T½ = 3.8235 d = 330 350 s, so λ ≈ 2.098e-6 /s (the program prints it on stderr). `Nucleus::lambda()` returns 0 for a stable nuclide.
</details>

<details>
<summary><b>Q:</b> Write the Bateman equations for a chain 1 → 2 → … → n.</summary>

**A:** `dN1/dt = −λ1 N1`, and `dNi/dt = λ(i−1) N(i−1) − λi Ni`. As a matrix, `dN/dt = A N` with `−λi` on the diagonal and `λ(i−1)` just below it (lower bidiagonal). `derivative()` in `NumericalMethod.cpp` is exactly this.
</details>

<details>
<summary><b>Q:</b> Hand-compute: parent T½ = 10 h, daughter T½ = 5 h, stable end. What's left after 10 h, from N0 = 1000?</summary>

**A:** Parent: 500. Daughter: `N0 λ1/(λ2−λ1) (e^(−λ1t) − e^(−λ2t))`. Here `λ2 = 2λ1`, so the prefactor is 1, and the bracket is `1/2 − 1/4`: 250. Stable end: the rest, 250. `twoMemberByHand()` checks all four solvers against these numbers.
</details>

<details>
<summary><b>Q:</b> Why does the textbook Bateman formula break when two decay constants are equal?</summary>

**A:** Every term divides by `∏ (λj − λi)`. If `λ1 = λ2` that's 0/0. The true answer is the limit, `N2 = N0 λt e^(−λt)` (and `N0 (λt)²/2 e^(−λt)` for a third equal member). `batemanClosedForm` throws `std::domain_error`; the matrix exponential has no division and gets the limit right. Test: `equalDecayConstants()`.
</details>

<details>
<summary><b>Q:</b> What if the two λ are not equal but differ by 1 part in 10⁷?</summary>

**A:** The formula is legal but you subtract two nearly equal exponentials and divide by a tiny gap. The test measures a relative error of ~1e-9 instead of ~1e-16: about 7 digits gone, one per factor of 10 in the gap. `solve()` switches to the matrix exponential below a relative gap of 1e-3.
</details>

<details>
<summary><b>Q:</b> Spot the problem: Pb-210 after 1 ms. Closed form says 1.36e-8 atoms. True value?</summary>

**A:** Early on, member k grows like `N0 λ1…λ(k−1) t^(k−1)/(k−1)!`: for Pb-210 (5th member) that's ~9.1e-21. The closed form builds that tiny number as a sum of much larger terms that almost cancel, so what's left is rounding noise around 1e-8 atoms (on its own it even gives −6e-11 atoms of Bi-210 at t = 0). `batemanClosedForm` measures `Σ|terms| / |Σ terms|`; above 1e4, `solve()` uses the matrix exponential. Test: `earlyTimesByHand()`.
</details>

<details>
<summary><b>Q:</b> What is transient equilibrium, with numbers from this chain?</summary>

**A:** A short-lived daughter (Po-218, 3 min) under a longer-lived parent (Rn-222, 3.8 d) quickly settles to a fixed activity ratio `A_d / A_p = λd / (λd − λp)`, here ≈ 1.0005. After that, the daughter decays "at the parent's pace". In the plot, Po-218, Pb-214 and Bi-214 plateau after ~1 h and fall with radon. Test: `transientEquilibrium()`.
</details>

<details>
<summary><b>Q:</b> And secular equilibrium?</summary>

**A:** The limit where the parent is so long-lived that `λp ≪ λd`: the daughter's activity equals the parent's. At 100 years the program gives Pb-210 (22 y) activity 4.27e-3 Bq and Bi-210 (5 d) 4.27e-3 Bq. Po-210 (138 d) is 1.8 % higher, because 138 d is not that small next to 22 y; the transient formula predicts it.
</details>

<details>
<summary><b>Q:</b> Why is "the total number of atoms stays N0" such a good test?</summary>

**A:** The chain ends in stable Pb-206, so atoms only move down the chain. The columns of `A` sum to zero, so `Σ Ni` is constant exactly. It checks every member at once with no hand computation. The 2019 code drifted by up to 0.04 % (1.00036e8 atoms from 1e8), so it had a bug. Test: `radonConservationAndAgreement()`.
</details>

<details>
<summary><b>Q:</b> Why did the 2019 RK4 create atoms?</summary>

**A:** It advanced each member separately with its parent held constant during the four RK4 stages, and used the parent's *already updated* value from the same step. The coupling term was then neither RK4 nor consistent between parent and child, so what left the parent didn't equal what arrived in the child. The fix (`rk4Advance`) advances the whole vector together: each stage evaluates `A N` for all members.
</details>

<details>
<summary><b>Q:</b> Spot the bug: radon222.txt, 2019, Rn-222 half-life = 2.592e5 s.</summary>

**A:** That's exactly 3.0 days; Rn-222's is 3.8235 days (330 350.4 s). The simulation showed radon halving at 259 200 s. It's fixed, and `radonHalfLife()` checks "one half-life → half left". The other half-lives in the file are rounded (e.g. Po-218 is 180 s in the file vs ~3.1 min); an exercise below updates them.
</details>

<details>
<summary><b>Q:</b> Why does RK4 need ~10⁸ steps for 100 years of radon?</summary>

**A:** The problem is **stiff**: λ spans 3.9e-3 /s (Po-218) to 1e-9 /s (Pb-210). Explicit RK4 is only stable for `h λmax < ~2.8` and only accurate well below that, so `main.cpp` keeps `h λmax ≤ 0.1`. 3.16e9 s × 3.85e-3 / 0.1 ≈ 1.2e8 steps (5 s here). Implicit methods (backward Euler, BDF) take big steps safely; the closed form doesn't step at all.
</details>

<details>
<summary><b>Q:</b> RK4 to 3e8 s takes 0.5 s, to 6e8 s takes 12.5 s. Why not 1 s?</summary>

**A:** Subnormal floats. Once radon and its short-lived daughters decay below ~2.2e-308 atoms, the CPU handles their arithmetic on a slow path (~100× slower). Counts below 1e-200 atoms are physically zero, so `rk4Advance` flushes them to 0. Measured before and after the fix.
</details>

<details>
<summary><b>Q:</b> How does "scaling and squaring" compute exp(A t), and what does it cost?</summary>

**A:** Pick s so `‖A t / 2^s‖ ≤ 1/2`, sum a short Taylor series for that small matrix, then square the result s times: `exp(M) = exp(M/2^s)^(2^s)`. Each squaring compounds rounding: an error ε in the small exponential becomes ~2^s ε. At 95 years s ≈ 25, and the atom total drifts by ~1e-9. That's why the test allows 1e-8 for it and 1e-12 for the closed form.
</details>

<details>
<summary><b>Q (numerics interview):</b> rewrite <code>(e^(−at) − e^(−bt)) / (b − a)</code> so it stays accurate when a ≈ b.</summary>

**A:** `e^(−at) · (−expm1(−(b − a)t)) / (b − a)`. `expm1(x) = e^x − 1` computed without cancellation for small x, and as `b → a` it tends to `t e^(−at)`, the equal-λ limit. Same family: `log1p`, log-sum-exp. Good exercise: use it for a 2-member chain and compare with the near-equal test.
</details>

<details>
<summary><b>Q (C++ interview):</b> what memory bugs did the 2019 <code>Reader</code> have?</summary>

**A:** `fTab = new string[fNCol]` sized the array by the number of *lines*, then wrote 7 fields into it: a heap overflow for any chain shorter than 7 lines. Every `Nucleus` was `new`ed and never deleted, and `Process()` summed `V_Ni[0..7]` whatever the chain length. The rewrite uses `std::vector<Nucleus>` by value (RAII), so there's nothing to free and nothing to overflow.
</details>

<details>
<summary><b>Q:</b> Which member of the real chain is missing from radon222.txt, and does it matter?</summary>

**A:** Po-214, between Bi-214 and Pb-210 (half-life ~164 µs). With a half-life that short it's in equilibrium with Bi-214 almost instantly and holds a tiny number of atoms, so leaving it out barely changes the other curves. Bi-214's small branch to Tl-210 is also ignored: this program only does linear chains.
</details>

## Try it yourself

1. Add `--activity` to print activities `A = λN` (Bq) instead of atom counts.
   <details><summary>Hint</summary>Multiply each column by <code>lambdas[i]</code> in <code>main.cpp</code>; the stable member is 0.</details>
2. Add Po-214 to `radon222.txt` and check how much the other curves move.
   <details><summary>Hint</summary>Look up its half-life on NNDC NuDat. RK4's step will collapse to microseconds, so compare methods with <code>--t-max 3600</code>.</details>
3. Update every half-life in the file from NNDC NuDat and see which curves shift.
   <details><summary>Hint</summary>The file is in seconds. Bi-214 is the most rounded (19.0 min in the file vs about 19.9 min).</details>
4. Write a Monte Carlo version: N0 = 1000 atoms, each decays in a step with probability `1 − e^(−λΔt)`. Plot it on top of the exact curves.
   <details><summary>Hint</summary>Use <code>std::binomial_distribution</code> per member per step. The noise scales like <code>√N</code>.</details>
5. Replace RK4 with backward Euler and count how many steps 100 years takes at the same accuracy.
   <details><summary>Hint</summary><code>(I − hA) N(k+1) = N(k)</code>. A is lower bidiagonal, so the solve is one forward substitution, no matrix library.</details>

## Go deeper

- H. Bateman, "Solution of a system of differential equations occurring in the theory of radioactive transformations", *Proc. Cambridge Philosophical Society* 15, 423–427 (1910).
- K. S. Krane, *Introductory Nuclear Physics*, chapter 6 "Radioactive Decay" (decay chains, equilibria).
- C. Moler and C. Van Loan, "Nineteen Dubious Ways to Compute the Exponential of a Matrix, Twenty-Five Years Later", *SIAM Review* 45(1), 2003.
- N. J. Higham, "The Scaling and Squaring Method for the Matrix Exponential Revisited", *SIAM J. Matrix Anal. Appl.* 26(4), 2005.
- D. Goldberg, "What Every Computer Scientist Should Know About Floating-Point Arithmetic", *ACM Computing Surveys* 23(1), 1991.
- E. Hairer and G. Wanner, *Solving Ordinary Differential Equations II: Stiff and Differential-Algebraic Problems*.
- Nuclear data: NNDC NuDat, https://www.nndc.bnl.gov/nudat3/
