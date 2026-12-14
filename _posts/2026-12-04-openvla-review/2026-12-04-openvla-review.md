---
title: OpenVLA
slug: openvla-review
description: OpenVLA 는 Open-source VLM 기반, 970K real-world robot demonstration data인 Open-X embodiment로 학습된 generalist robot manipulation policy이며, 다양한 robot embodiment, task 에, Data, parameter-efficient 하게 Adapt 시킬 수 있으며, generalist manipulation 에서 기존 closed/open-source model과 비교해, 강력한 성능을 보여 준다.
date: 2026-12-10
tags:
  - vla
  - architecture
series: ''
series_order: null
published: true
layout: post
related_posts: false
toc:
  sidebar: right
---

OpenVLA 공식 website: [https://openvla.github.io/](https://openvla.github.io/)

CoRL 2024 poster session

### **0. Takeaways**

***

### **1. Problem setup**

#### 1.1 Problem #1

이 논문이 발표될 당시, 기존 주요 VLA 모델들은 대부분 비공개이거나 접근성이 제한되어 있었다. 따라서 외부 연구자가 모델 가중치를 확보하거나, 모델 아키텍처·학습 절차·데이터 구성의 세부 사항을 확인하고 활용하기 어려웠다.

##### **1.1.1 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?**

모델과 학습 구현에 대한 접근성이 제한되면, 연구자는 기존 연구의 결과를 재현하거나 같은 모델을 출발점으로 새로운 방법을 비교·검증하기 어렵다. 구체적으로 다음과 같은 제약이 발생한다.

1. 모델의 architecture, 학습 방법, 데이터 혼합 비율 등을 바꿔 보면서 **어떤**<strong class="cms-color-text tex2jax_ignore" data-color="auto"> 선택이 성능에 </strong>**영향을 주는지 독립적으로 검증하기 어렵다.**
2. 기존 모델을 자신의 연구에 맞게 수정하거나 확장하기 어려워, 필요한 모델과 학습 환경을 별도로 구축해야 하는 부담이 커진다.

따라서 모델 가중치와 학습 절차를 공개하는 것은 다른 연구자가 기존 결과를 재현하고, 비교하고, 확장할 수 있는 기반을 제공한다는 점에서 중요하다.

##### **1.1.2 어떻게 해결하는가?**

OpenVLA는 학습된 모델 가중치와 코드베이스를 공개하고, 논문을 통해 아키텍처·학습 절차·데이터 구성 및 주요 설계 선택을 설명한다. 또한 미세조정과 배포를 위한 구현을 제공하여, 연구자가 공개된 모델을 출발점으로 자신의 환경에 맞게 활용할 수 있도록 한다.

다만, OpenVLA는 기존 pretrained model을 기반으로 만들어진 모델이며, **그 위에서 OpenVLA를 학습하고 활용하는 데 필요한 자료를 공개한다.**

#### **2. Problem #2**

사전학습된 VLA를 새로운 로봇, 환경, 작업에 적용할 때에는 추가적인 adapt가 필요할 수 있다. 이러한 경우, 목표 환경의 로봇 시연 데이터를 이용해 모델을 FT(Fine-Tuning)하고, 실제 하드웨어(로봇)에서 실행할 수 있도록 준비해야 한다.

그러나 기존 VLA 연구에서는 **새로운 조건에 모델을 효과적으로 적응시키고 배포하는 방법, 특히 제한된 계산 자원에서 이를 수행하는 방법이 충분히 검증·정리되지 않았다.**

여기서 새로운 로봇이나 작업이 주어질 때마다 반드시 데이터를 수집하고 미세조정해야 한다는 뜻은 아니다. 기존 모델이 그대로 일반화할 수도 있다. 

OpenVLA가 해결하고자 하는 상황은, **추가 적응이 필요한 상황에서, 어떤 방법으로 데이터와 계산 자원의 부담을 줄이면서 필요한 성능을 얻을 것인가**이다.

##### **1.2.1 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?**

모델이 공개되어 있어도, 자신의 로봇과 작업에 적용하는 데 필요한 데이터·계산 자원·실행 환경의 요구사항이 높으면 실제로 활용하기 어려울 수 있다.

예를 들어 FT에 많은 demonstration data나 GPU 메모리가 필요하면, 제한된 computing resource를 가진 연구자는  모델을 목표 환경에 adapt시키기 어렵다. FT에 성공하더라도 추론에 필요한 메모리나 실행 속도가 사용 가능한 하드웨어의 조건과 맞지 않으면 실제 로봇 제어에 활용하기 어려울 수 있다.

따라서 **모델에 접근할 수 있는가**와 **그 모델을 자신의 환경에서 감당할 수 있는 비용으로 학습하고 실행할 수 있는가**는 별개의 문제다. 공개된 VLA가 실제 연구와 로봇 응용에 활용되려면, 성능뿐 아니라 적응과 실행에 필요한 자원도 함께 검토해야 한다.

##### **1.2.2 어떻게 해결하는가?**

OpenVLA는 사전학습된 모델을 목표 환경의 demonstration data 로 FT하여, 새로운 로봇 셋업과 task에 adapt시키는 효율적인 FT 방법을 평가한다. 이때 FT 자체가 항상 저렴하거나 효율적인 것은 아니므로, 다음 세 가지를 구분하여 검증한다.

1. 데이터 효율성

목표 작업의 비교적 적은 시연 데이터로 OpenVLA를 FT했을 때 얼마나 잘 동작하는지 평가한다. 또한 다른 pretrained policy를 FT하는 방법이나, 목표 작업 데이터만으로 정책을 처음부터 학습하는 방법과 비교한다.

이를 통해 **“사전학습된 OpenVLA를 출발점으로 사용하는 것이 새로운 작업을 학습하는 데 유리한가?”** 를 확인한다. 

2. 파라미터 및 계산 자원 효율적인 FT

전체 파라미터를 학습하는 full FT와, 일부 파라미터만 학습하거나 LoRA를 적용하는 방법들을 비교한다. 각 방법의 로봇 작업 성공률, 학습 대상 파라미터 수, GPU 메모리 요구량을 함께 평가한다.

이를 통해 **“학습 자원의 부담을 줄이면서도 필요한 로봇 수행 성능을 유지할 수 있는가?”** 를 확인한다.

OpenVLA에서, 비교한 FT방법 중 성능과 학습 메모리 요구량 사이에서 가장 좋은 절충안을 보인 방법은 **LoRA(rank=32)** 이며, full-FT 대비 업데이트해야 할 파라미터 수는 1.4% 수준이며, 계산 비용은 1/8 수준이며, 성능은 거의 동일한 수준을 유지한다.

3. 메모리 효율적인 추론

학습된 모델을 실행할 때 필요한 GPU 메모리를 줄이기 위해 quantization을 적용하고, 메모리 사용량과 로봇 수행 성능에 미치는 영향을 평가한다.

이를 통해 **“더 적은 GPU 메모리로 모델을 실행하면서도 수행 성능을 유지할 수 있는가?”** 를 확인한다. 이 내용은 5.4절에서 다룬다.

이 과정에서 OpenVLA는 기존 미세조정·양자화 기법을 VLA에 적용하고 비교하여, **어떤 선택이 성능과 자원 요구량 사이에서 유리한 절충을 제공하는지** 실험적으로 제시한다. 

***

### **2. Architecture**

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-04%2015.07.26.png" alt=""><figcaption>Fig.1 Overall procedure of OpenVLA</figcaption></figure>

**OpenVLA**는 VLM을 기반으로 하는 VLA로, 다양한 작업과 로봇 환경을 다루는 범용 로봇 조작 정책(generalist robot manipulation policy)이다. 

**사전학습된 시각·언어 모델(VLM)을 로봇 행동 데이터로 FT하여, 현재의 이미지 관찰과 자연어 지시로부터 로봇의 다음 행동을 예측**한다.

이때 **로봇의 행동을 action token으로 표현**하여, 언어 모델의 next-token prediction을 행동 예측에도 활용한다.

**OpenVLA에서는 로봇의 행동을** $[\Delta x, \Delta \theta, \Delta \mathrm{Grip}] \in R^7$**으로 나타낸다**. 여기서 $\Delta x$는 end-effector의 이동을 제어하는 3개 성분을, $\Delta \theta$는 회전을 제어하는 3개 성분을, $\Delta \mathrm{Grip}$은 그리퍼의 열림과 닫힘을 제어하는 1개 성분을 의미한다. 즉, 세 묶음으로 표현되어 있지만, 전체 행동 벡터는 총 7개의 성분으로 구성된다.

예를 들어, 시간 $t$에서의 행동 벡터를 $a_t$로 표기하면 다음과 같다.

$$
a_t =
\left[
\underbrace{\Delta x_t}_{3},
\underbrace{\Delta \theta_t}_{3},
\underbrace{\Delta \mathrm{Grip}_t}_{1}
\right]
\in \mathbb{R}^{7}
$$

수식 아래의 숫자는 각 묶음에 포함된 성분의 개수를 나타낸다. 

이동에 해당하는 $\Delta x_t$는 $x$, $y$, $z$ 방향의 세 성분으로 구성된다. 회전에 해당하는 $\Delta \theta_t$도 세 성분으로 구성되며, RPY표현을 사용하는 경우, 각각 roll, pitch, yaw에 대응한다. 마지막 $\Delta \mathrm{Grip}\_t$는 그리퍼를 열거나 닫도록 제어하는 값이다.

즉, **하나의 행동 벡터에는 로봇의 손끝을 어떻게 이동시키고 회전시킬지, 그리고 그리퍼를 어떻게 제어할지가 담겨** 있다.

여기서는 OpenVLA의 architecture를 **여섯 구성 요소**로 나누어 설명한다. 6개 요소 각각이 순차적으로 연결되는 것은 아니다. 각각을 살펴보기 전에, 로봇의 행동을 표현하는 action token이 무엇인지 먼저 알아본다.

##### **Action token**

**LLM에서 token은 텍스트를 표현하고 처리하는 데 사용하는 단위**이다. 

Tokenizer는 입력 텍스트를 token으로 나누고, vocabulary에 정의된 대응 관계에 따라 각 token을 정수 형태의 token ID로 변환한다. 

이후 모델의 embedding layer가 각 token ID에 대응하는 벡터를 가져와, 모델이 처리할 수 있는 representation을 만든다.

Autoregressive LLM은, 입력과 지금까지 생성한 token을 바탕으로 다음 token의 확률 분포를 예측하고, 예측한 token별 확률분포를 바탕으로, 다음에 올 가장 그럴듯한 token을 선택한다. 선택한 token을 이후 예측의 condition에 포함하면서 이 과정을 반복한다.

**OpenVLA는 이러한 next-token prediction을 로봇의 행동 예측에도 활용**한다. 

이를 위해 **로봇 행동의 각 성분값을 구간으로 이산화**하고, 해당 구간을 기존 언어 모델 vocabulary의 token ID에 대응시킨다. 이렇게 **행동 성분값을 나타내는 데 사용하는 token을 action token**이라고 한다.

즉, **action token은 로봇의 행동값을 언어 모델이 예측할 수 있는 이산적인 기호로 표현**한 것이다. OpenVLA의 7차원 행동 표현에서는 각 성분을 하나의 action token으로 나타내므로, 하나의 행동 벡터는 일곱 개의 action token으로 표현된다.

OpenVLA는 robot action 을 7개의 성분으로 표현한다고 했다. training data에는, **7D robot action의 각 성분의 실제 수치값이 나와 있는데, 각각의 데이터셋, gripper를 제외한 6개 성분에 대하여, 1% \~ 99%분위수의 값을 구하고, [-1, 1] 구간으로 정규화**한다. 만약 1% 분위수 미만, 99% 분위수를 초과하는 이상치 데이터의 경우는, 경계 값으로 clipping 한다.

이후에, [-1, 1]을 256개 구간으로 나누고, Action tokenizer 가, normalized 7D robot action 을 받아, 몇 번째 구간에 해당하는지 구하고, 해당 구간의 token ID 를 반환한다.

**Action token은, 이산화(256개)된 행동값의 특정 구간을 나타내며, 모든 행동 성분은 같은 action token ID 집합을 공유**한다.

각 Action token 들은, 구간 정보를 나타내며, 7D robot action의 각각의 성분들은 Action token 을 서로 공유한다. 

![](./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-11%2001.33.15.png)

##### **1. Action tokenizer**

**Normalized 7D robot action** $\rightarrow$ **Action token ID**

Fig.2 에는 나와 있지 않으며, Training data에 있는 실제 로봇 행동들의 수치값을, action token 으로 바꿔 주는 역할을 한다. 

정규화된 7D robot action을 받아, [-1, 1]을 256개 구간으로 나눈 구간 중, 몇 번째 구간에 해당하는지 구한다. 

그 구간을 $k$ 라고 하면, **Llama tokenizer의 vocabulary의 총 개수 32000개 에서, 해당 구간을 뺀 값을 Action token ID 로 사용**하는 것이다.

$\text{action token ID} = 32000-k, \qquad k\in\\{1,\ldots,256\\}$

이렇게, action token에 별도의 token ID 를 부여하는 것이 아니라, Llama tokenizer vocabulary 의 마지막 256개 token 을 action token 으로 재사용하는 이유는 무엇인가? 

$\rightarrow$ 첫째, 구현이 단순해지기 때문이다. 
$\rightarrow$ 둘째, action token 을 위한 별도의 vocabulary 를 확장할 필요가 없어지고, 기존 LLM의 input embedding, LM head 를 활용하여, 로봇 행동을 next-token prediction 으로 학습할 수 있기 때문이다.

##### **2. Vision Encoder (DinoV2 + SigLIP)**

**OpenVLA image input** $\rightarrow$ **image representation**

OpenVLA는 현재 이미지를 입력으로 받는다. **input image 에서 representation 을 뽑기 위해서, DinoV2와 SigLIP을 결합하여 사용**한다. 이는 OpenVLA의 VLM backbone 인 Prismatic VLM의 구조를 그대로 가져 온 것이다.

input image는, DinoV2, SigLIP image encoder 를 각각 통과해, image representation 을 뽑고, channel-wise 하게 concat 한다. 그리고 MLP projector로, image representation 들을 LLM embedding space 에 mapping 해 준다.

왜 dual image encoder 구조를 채택하는가? 

$\rightarrow$ DinoV2, SigLIP은 서로 다른 방법으로 학습되었다. DinoV2는 image 자체를 이용하는 Self-supervised 방법으로 학습해, text label 없이도 image의 구조와 patch-level 시각 정보를 표현하도록 학습하며,
 SigLIP은 image, text pair의 대응 관계를 pairwise sigmoid loss로 학습해, language representation 과 연결되는 image representation 및 그 representation 을 추출하는 방법을 학습한다.

**OpenVLA의 dual encoder 구조는, 이렇게 서로 다른 학습 방식으로 얻은 image representation 을 결합해, image 이해 능력을 보완하려는 설계**이다.

##### **3. MLP projector**

**Concatenated image representation** $\rightarrow$ **LLM input image embedding**

Dual vision encoder에서 추출한 **image representation을,** channel-wise concat 한 후에, **LLM의 feature space 로 mapping** 해 준다. 

왜 MLP projector 를 설계하였는가?

$\rightarrow$ image representation 을, LLM input embedding 으로 만들어, LLM이 image representation 도 활용할 수 있도록 하기 위해서이다.

##### **4. Llama tokenizer**

i**nput 자연어 instruction** $\rightarrow$ **token ID**

OpenVLA 는 입력으로 현재 image, 자연어 instruction 을 받는다. backbone VLM의 LLM 인 Llama의 tokenizer는, **OpenVLA input 자연어 instruction을 Llama tokenizer 의 vocabulary 를 참조해, token ID로 변환**한다.

##### **5. backbone LLM (Llama 2 7B)**

**image emebdding, text embedding** $\rightarrow$ **Next token ID**

**backbone LLM**인 Llama 2 7B은, dual vision encoder $\rightarrow$ MLP layer 를 통과해 나온 **image embeddig과**, Llama tokenizer $\rightarrow$ embedding matrix 를 통과해 나온 **text embedding 을 입력으로 받아,** LLM의 마지막 Layer의 출력 hidden vector 를 LM head 에 넣어 Vocabulary token logit 을 출력하고, 이 logit들을 기반(Softmax 를 취해 Token별 확률분포로 변환)으로, **다음에 올 token 을 Autoregressive 하게 예측**한다. 

**로봇의 다음 행동을 한 번 예측할 때, 생성되는 action token의 개수는 7이다**.(code level 에서 생성 token 최대 수를 7로 제한)

7개 action token 각각은, 7D robot action의 각 성분과 일대일 대응된다.

##### **6. Action De-tokenizer + 역정규화**

**7D action token ID** $\rightarrow$ **7D robot action vector (하나의 행동 예측 시)**

**Action De-tokenizer 는, LLM이 출력한 action token 을 입력으로 받아서, 실제 7D robot action을 반환**한다.

생성된 action token은, 특정 구간을 나타낸다. action de-tokenizer 는 7D action token ID 를 받아서, 각 **action token ID에 해당하는 구간을 찾고, 각 구간의 중앙값으로 변환**한다. 

**이후 역정규화 단계에서, 데이터셋별, 성분별 통계를 이용해, 각 성분에 맞는 원래 행동 scale 로 복원**한다. 마찬가지로 그리퍼 제어 성분은 제외이다.

그러면, 한 번의 7D Robot action vector가 출력으로 나오게 된다.

### 3. Training setup

이 절에서는 OpenVLA의 학습 과정에서, 어떤 dataset 을 사용하는지, training objective 는 무엇인지, 실제 학습 시 어떤 setup을 사용했는지를 알아본다.

##### 3.1 Training Data

OpenVLA는, 다양한 robot setup에서도 별도의 adaptation 없이 잘 동작하며, 새로운 robot setup 에서도 효율적인 FT를 통해서 잘 adapt 할 수 있어야 한다. 

이를 위해서, OpenVLA 는 Open-X-Embodiment(OpenX) 라는 dataset 을 사용한다. 

**OpenX는, 여러 출처의 robot dataset을 공통된 저장 형식으로 모은 data 모음**이며, 각 dataset 에는, 다양한 task 를 수행한 demonstration trajectory 가 포함되어 있다. task의 정의와 분류 방식은 각 dataset 마다 다르지만, **OpenVLA는 demonstration 에 연결된 자연어 instrruction을 작업 조건으로 활용**한다. 

모델은 현재 이미지 관측과 instruction 을 입력받아, 해당 task 를 수행하는 demonstration trajectory 를 action token으로 예측하도록 학습된다. 

**OpenX를 OpenVLA training dataset 으로 구성할 때에는, 다양한 robot embodiment , scene, task 를 최대한 잘 포착**할 수 있도록 한다. 

OpenVLA 에서는 다음 기준에 따라서 **OpenX dataset을 정제해, 970K robot demonstration episode** 를 모은다.

1. Training data는 일관된 입출력 형식을 가질 것
$\rightarrow$ 1. maniplation data 일 것
$\rightarrow$ 2. 작업 장면을 외부에서 관찰하는 최소 1개 이상의 3인칭 카메라가 존재할 것
$\rightarrow$ 3. single arm의 end-effector 를 기준으로 제어하는 dataset일 것.
2. 최종 training data mixture 는 embodiment, scene, task 전반에 걸쳐, 균형잡힌 혼합 비율을 가져야 할 것
$\rightarrow$ Octo training dataset의 비율을 활용하여, heuristic 한 비율로 데이터를 혼합한다. 자세한 혼합 비율은 하단 Table 2 에 나와 있다. 

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-11%2013.16.31.png" alt=""><figcaption>Table 2. OpenVLA training dataset mixture proportion(OpenX)</figcaption></figure>

**OpenVLA 는 이렇게 OpenX dataset을, 상기한 필터링 기준, 혼합 비율을 적용해, 970K demonstration episode 를 구성하며, dataset 혼합 비율을 따라 sampling** 한다. 

다만 data 혼합 비율은 전체 training procedure에서 고정되어 있지는 않았는데, 저자들이 새롭게 추가한, DROID dataset(10%)의 action token prediction accuracy가 학습 내내 낮게 유지되는 경향이 있어, DROID dataset의 다양성을 충분히 학습하려면, 더 큰 모델이나, 너 높은 혼합 비중이 필요하다고 설명하였다. 

최종 모델의 품질을 고려하여, 마지막 1/3 의 학습에선 DROID dataset을 제외하고, 10%의 비율은 나머지 dataset들에 분배하였다. 

##### 3.2 Training objective

**OpenVLA는** pre-trained Prismatic VLM 을 기반으로, image observation과 자연어 instruction 을 입력으로 받아, **demonstration data에 기록된 action 을 예측하도록 학습**한다. 

**OpenVLA는 연속적인 action을 정답 action token 으로 변환하고, teacher forcing을 적용한 next-token prediction과 CE loss 를 이용해 모델을 FT**한다.

이 절에서는 prismatic VLM을 이용해, OpenVLA 를 학습하는 Full-FT 과정을 설명한다.

###### 3.2.1 Demonstration data $\rightarrow$ 정답 action token

demonstration data의 한 시점에서 사용하는 학습 정보를, 다음과 같이 표현할 수 있다. 

$$ (I_t, \ell, \mathbf{a_t}) $$

여기서 $I_t$는 시간 $t$의 image observation, $\ell$은 수행할 작업을 나타내는 자연어 instruction, $\mathbf{a_t}$는 해당 시점의 action vector 이다.

$\mathbf{a_t}$**는 모델이 예측한 action이 아니라, demonstration data에 이미 기록되어 있는 정답 action**이다. 이를 **action tokenizer를 통해 action token으로 변환**하여 학습에 사용할 정답을 만든다.

###### 3.2.2 Teacher forcing을 적용한 Next-token prediction

시간 $t$의 행동 벡터 $\mathbf{a_t}$를 변환하여 얻은 정답 action token의 sequence 를 다음과 같이 나타낸다.

$$
\mathbf{y}_{t} = \left(y_{t,1}, y_{t,2}, \ldots, y_{t,7}\right)
$$

여기서 t는 demonstration의 시간 index 이고, 두번째 아래첨자는 해당 시점의 action 을 구성하는 7개 token 중에서 몇 번째 token 인지를 나타낸다. 

$\mathbf{y}_{t}$의 각 항 $y_{t,j}$ 는 action vector의 각 성분에 해당하는 **정답 token ID**이다. 

OpenVLA는 image, instruction과 함께, **같은 시점의 action을 구성하는 token 중 앞서 위치한 action token들을 조건으로, 다음 action token을 예측**한다.

이때 앞선 action token들의 sequence를 $y_{t,<j}$로 나타내면 다음과 같다.

$$

y_{t,<j} = \left(y_{t,1}, y_{t,2}, \ldots, y_{t,j-1}\right)
$$

이때, **training 시에는, 이전 token 들에, 모델의 예측값 대신 정답 action token 을 사용하며, 이를 teacher forcing** 이라고 한다.

추가로, next-token prediction의 위치 정렬(shifted right)과, casual mask 를 적용하여, 자신보다 미래의 action token은 참조할 수 없도록 한다. 

또한, **이전 token 으로 사용할 정답 token들이 모두 주어져 있기 때문에, 여러 위치에서의 next-token prediction을 한 번의 forward pass 에서 병렬로 계산**할 수 있다.

###### 3.2.3 Cross-entropy loss

LLM이 계산한 hidden vector는 LM head를 거쳐, vocabulary 전체에 대한 logit들로 변환된다. 이후에는 이 logit들로부터 **각 token ID의 예측 확률을 계산하고, 정답 token ID에 부여한 확률을 이용해, CE loss 를 계산**한다.

시간 $t$ 의 $j$ 번째 정답 행동 토큰 하나에 대한 loss는 다음과 같다.

$$
\mathcal{L}_{t,j} = -\log p_{\Theta}\left(y_{t,j} \mid I_t, \ell, y_{t,<j}\right)
$$

정답 token에 부여한 확률이 높을수록 loss는 작아지고, 정답 token에 부여한 확률이 낮을수록 loss는 커진다. 

이때, $p_{\Theta}$는 **OpenVLA가 다음 action token에 부여하는 확률**이다.

$$
p_{\theta}\left(y_{t,j} \mid I_t, \ell, y_{t,<j}\right)
$$

따라서 **모델은 image, instruction, 그리고 이전의 정답 action token 들이 주어진 상태로, 바로 다음 action token으로 정답 action token 을 예측할 확률이 높아지도록 parameter** $\Theta$ **를 학습**시킨다.

실제 학습 시에는, batch에 포함된 sample들의 **유효한 정답 token 위치에 대한 CE loss를 평균**내어 최적화한다. 각 sample이 7개의 action token으로 구성된다면 총 7B개 위치를, EOS까지 포함한다면 총 8B개 위치를 평균낸다. 여기서 B는 batch size이며, prompt, image token, padding 등 loss 계산에서 제외하도록 지정된 위치는 평균에 포함하지 않는다.

$$
\mathcal{L}_{t}^{\mathrm{action}} = \frac{1}{7}\sum_{j=1}^{7}\mathcal{L}_{t,j}
$$

$$
\mathcal{L}_{\mathrm{batch}}^{\mathrm{action}} = \frac{1}{B}\sum_{b=1}^{B}\left(\frac{1}{7}\sum_{j=1}^{7}\mathcal{L}_{b,j}\right) = \frac{1}{7B}\sum_{b=1}^{B}\sum_{j=1}^{7}\mathcal{L}_{b,j}
$$

실제 Code 상으로는, \<EOS> token까지 학습의 대상이며, EOS까지 포함하면, 

$$
y_{t,8} = \mathrm{<EOS>}, 
\mathcal{L}_{t} = -\frac{1}{8}\sum_{j=1}^{8}\log p_{\Theta}\left(y_{t,j} \mid I_t, \ell, y_{t,<j}\right)
$$

와 같이 한 sample에 대한 Training objective function 을 작성할 수 있다.

##### 3.3 Training setup

앞선 3.2절에서는 정답 action token에 부여한 확률을 이용해 CE loss를 계산하고, 이 loss가 작아지도록 모델의 parameter Θ를 학습한다고 했다.

그러면 **OpenVLA는 어떤 가중치로 학습을 시작할까? 그리고 2절에서 살펴본 6개의 구성 요소 중 어떤 모듈의 parameter가 Θ에 포함될까?**

###### 3.3.1 가중치 초기화

OpenVLA는 **이미 image와 text를 함께 처리하도록 학습된 Prismatic-7B VLM**을 출발점으로 사용한다.

구체적으로, vision encoder를 구성하는 Dinov2와 SigLIP은 각각의 pretrained weight로 초기화한다. 그리고 Prismatic VLM의 checkpoint에서 MLP projector와 Llama 2 7B의 가중치를 불러온다. 이때 checkpoint에 vision encoder의 가중치도 포함되어 있으면 해당 가중치를 불러와 사용한다.

**그러면 로봇의 action을 예측하기 위해 output layer는 새로 초기화**해야 할까?

2절에서 설명했듯이, OpenVLA는 Llama tokenizer의 기존 vocabulary에서 256개의 token ID를 action token으로 재사용한다. 따라서 **기존 LLM의 input embedding과 LM head를 그대로 가져와** 각 action token이 어떤 상황에서 예측되어야 하는지를 로봇의 demonstration data로 학습할 수 있다.

###### 3.3.2 학습 대상 모듈

OpenVLA는 3.1절에서 구성한 OpenX dataset으로 Prismatic VLM을 **Full-FT**한다. 이때 학습되는 모듈은 2절의 구성 요소 중 \*\*② Vision encoder(Dinov2, SigLIP), ③ MLP projector, ⑤ Backbone LLM(Llama 2 7B)\*\*이다.

여기서 한 가지 궁금한 점이 있다. 3.2.3절에서 image token에 해당하는 위치는 CE loss 계산에서 제외한다고 했다. 그런데 vision encoder는 어떻게 학습되는 것일까?

예를 들어, “컵을 집어라”라는 instruction이 주어졌다고 하자. 같은 위치에서 출발하더라도 컵이 그리퍼의 왼쪽에 있는지, 오른쪽에 있는지에 따라 그리퍼를 이동시켜야 하는 방향은 달라진다.

이때 모델이 이동 방향에 해당하는 action token에 부여하는 확률은 컵의 위치를 담은 image representation 에 따라 달라질 수 있다. 따라서 **action token 위치에서 계산한 loss의 gradient가 LLM과 MLP projector를 거쳐 vision encoder까지 전달된다.** 즉, image token 자체를 예측하는 loss가 없어도 vision encoder를 학습시킬 수 있다.

실제로 저자들은 BridgeData V2를 이용한 사전 실험에서 vision encoder를 함께 FT했을 때 더 높은 task success rate를 얻었다. 저자들은 **정밀한 로봇 제어에 필요한 물체의 세부적인 위치 정보를 기존 vision encoder가 충분히 포착하지 못할 수 있다**고 보았다. 추가로, VLM과는 다르게, 예측해야 할 대상이 language token 에서 action token으로 바뀌었기 때문에, vision encoder 를 freeze 하는 것 보다, action token 예측에 필요한 representation 을 잘 뽑을 수 있도록 학습시키는 것이 성능 향상을 가져왔을 수도 있다고 생각한다.

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2000.16.24.png" alt=""><figcaption>table 10(appendix). Frozen vision encoder(left) vs Fine-tuned vision encoder(right)</figcaption></figure>

한편, Action tokenizer, Llama tokenizer, Action de-tokenizer 및 역정규화는 정해진 규칙과 통계값에 따라 데이터를 변환한다. 이 과정에서 사용하는 규칙과 통계값은 CE loss를 통해 업데이트되지 않는다.

###### 3.3.3 하이퍼파라미터 및 학습 환경

저자들은 최종 모델을 학습하기에 앞서, BridgeData V2에서 입력 이미지의 해상도와 learning rate 등을 바꿔 가며 실험하였다.

예를 들어, 입력 이미지의 해상도를 224 × 224에서 384 × 384로 높였을 때 학습 시간은 약 3배로 늘어났으나, 해당 실험에서는 성능 차이가 관찰되지 않았다. 이에 따라 **최종 모델에서는 224 × 224 resolution 의 이미지를 사용**하였다.

또한, 여러 learning rate를 비교한 결과 **2 × 10⁻⁵로 고정**했을 때 가장 좋은 성능을 얻었으며, learning rate warmup을 적용했을 때 추가적인 이점은 관찰되지 않았다.

논문과 공개된 checkpoint의 학습 설정, 공식 코드를 바탕으로 최종 모델의 학습 환경을 정리하면 다음과 같다.

| 항목 | 설정 |
| --- | --- |
| Input image resolution | 224 × 224 |
| Optimizer | AdamW |
| Learning rate | 2 × 10⁻⁵ (constant) |
| Warmup ratio / Weight decay | 0 / 0 |
| Max gradient norm | 1.0 |
| Batch size per GPU | 32 |
| Global batch size | 2,048 |
| GPU | NVIDIA A100 64장 |
| 분산 학습 및 메모리 관리 | FSDP, BF16 mixed precision, gradient checkpointing |
| 최종 학습량 (논문 기준) | 27 epochs |
| 학습 시간 | 14일 (약 21,500 A100 GPU-hours) |

여기서 3.2.3절의 batch size B는 2,048이다. 각 GPU에서 32개의 sample을 처리하고, 총 64개의 GPU를 사용하므로 한 번의 parameter update에 32 × 64 = 2,048개의 sample을 사용한다.

이때 sample 하나는 3.2.1절에서 설명한 **demonstration의 한 시점에 해당하는 image observation, instruction, action의 묶음**이다. 따라서 각 sample에 7개의 action token과 EOS token 1개가 포함된다면, 한 번의 update에 총 **2,048 × 8 = 16,384개 위치**의 정답 token이 사용된다.

저자들은 **training data에 대한 action token prediction accuracy가 95%를 넘어설 때까지** 실제 로봇의 task 수행 성능도 계속 향상되었다고 보고했다. 여기서 95%는 학습 중 정답 action token을 맞힌 비율을 의미한다. 

학습 시에는 앞선 정답 action token을 알고 있으므로 teacher forcing을 적용할 수 있었다. 그렇다면 **정답 action token이 주어지지 않는 inference 시에는 7개의 action token을 어떻게 생성하고, 이를 실제 로봇의 행동으로 변환할까?** 다음 절에서 알아본다.

그러면 여기서 말하는 **action token prediction accuracy는 어떻게 측정할까?**

3.2.3절에서는 각 위치에서 정답 token ID에 부여한 확률을 이용하여 CE loss를 계산하였다. 반면, accuracy를 측정할 때는 **vocabulary 전체에서 logit이 가장 큰 token ID가 정답 token ID와 일치하는지**를 확인한다.

이때도 3.2.2절에서 설명한 teacher forcing이 적용된다. 예를 들어, 모델이 첫 번째 action token을 틀렸다고 하자. 이 경우에도 두 번째 action token을 예측할 때는 첫 번째 정답 action token이 주어진다. 따라서 두 번째 token은 맞힐 수 있다.

각 sample이 7개의 action token으로 구성되어 있다고 하자. 이때 계산에 사용한 batch의 크기를 $B$라고 하면, action token prediction accuracy는 다음과 같이 나타낼 수 있다.

$$
\mathrm{Acc}_{\mathrm{action}} = \frac{1}{7B}\sum_{b=1}^{B}\sum_{j=1}^{7}\mathbf{1}\!\left[\hat{y}^{\mathrm{TF}}_{b,j}=y_{b,j}\right]
$$

여기서 $y_{b,j}$는 $b$번째 sample의 $j$번째 정답 action token ID이고, $\hat{y}^{\mathrm{TF}}_{b,j}$는 teacher forcing을 적용했을 때 해당 위치에서 모델이 가장 높은 logit을 부여한 token ID이다. 두 ID가 일치하면 1, 일치하지 않으면 0으로 계산한다.

3.2.3절에서 CE loss를 계산할 때는 EOS token까지 포함하였다. 하지만 **action token prediction accuracy를 계산할 때는 EOS token을 제외하고 7개의 action token만을 대상으로 한다.**

예를 들어, 20개의 sample에 포함된 140개의 action token 중 133개를 맞히면 accuracy는 95%이다. 만약 틀린 7개의 token이 서로 다른 7개의 sample에서 하나씩 나왔다면, 7개 성분을 모두 맞힌 sample은 20개 중 13개로 65%에 해당한다.

즉, **어떤 단위로 정답을 세느냐에 따라 같은 예측 결과로도 정확도가 달라진다.** 실제 로봇이 ‘컵을 집어라’와 같은 instruction을 얼마나 잘 수행하는지는 로봇이 직접 task를 수행한 결과를 통해 별도로 평가한다.

### 4. Inference

3.2절에서는 image observation $I_t$와 자연어 instruction $\ell$, 그리고 앞선 정답 action token들을 이용해 다음 action token을 예측하도록 OpenVLA를 학습하였다.

이번에는 3.3.2절에서 예로 들었던 **‘컵을 집어라’라는 instruction이 주어졌을 때, OpenVLA가 어떤 과정을 거쳐 로봇의 행동을 결정하는지** 살펴보자.

##### 4.1 Model input

우선 카메라로 촬영한 현재 image와 ‘컵을 집어라’라는 instruction을 모델에 입력한다. 이때 공식 코드에서 사용하는 prompt 형식에 맞춰 instruction을 작성하면 다음과 같다.

In: What action should the robot take to pick up the cup?  
Out:

2절에서 살펴본 것처럼, image는 vision encoder와 MLP projector를 거쳐 LLM의 입력으로 사용된다. 이때 prompt는 Out:에서 끝나고, 그 뒤를 채울 정답 action token은 주어지지 않는다.

컵을 집기 위해서는 그리퍼를 컵 근처로 이동시키고, 컵을 잡은 뒤 들어 올려야 한다. 그렇다면 OpenVLA는 이 일련의 행동을 한 번에 예측할까?

OpenVLA가 한 번의 inference를 통해 예측하는 것은 **현재 image에서 주어진 instruction을 수행하기 위해 로봇이 지금 취해야 할 하나의 action**이다. 이때 하나의 7D action을 표현하기 위해 7개의 action token을 생성한다.

##### 4.2 Autoregressive action token generation

3.2.2절에서 정답 action token의 sequence를 $\mathbf{y}_t$로 나타냈다. 이와 구분하기 위해 모델이 생성한 action token의 sequence를 다음과 같이 나타내자.

$$
\hat{\mathbf{y}}_t = \left(\hat{y}_{t,1},\hat{y}_{t,2},\ldots,\hat{y}_{t,7}\right)
$$

첫 번째 action token을 예측할 때는 앞서 생성한 action token이 없다. 우선 image와 prompt를 입력받은 LLM이 마지막 입력 위치에서 계산한 hidden vector를 LM head에 통과시켜 vocabulary 전체에 대한 logit을 얻는다. OpenVLA-7B의 공식 예제에서는 이 중 logit이 가장 큰 token ID를 선택하는 **greedy decoding**을 사용한다.

그러면 두 번째 action token을 예측할 때는 어떨까?

예를 들어, 첫 번째로 생성한 token ID가 31900이라고 하자. Training 시에는 첫 번째 **정답 action token**이 주어졌다. 반면, inference 시에는 **모델이 직접 생성한 31900을 입력 sequence에 추가하여 두 번째 action token을 예측**한다. 이어서 31872가 생성되었다면, 세 번째 action token을 예측할 때는 31900과 31872를 모두 참조할 수 있다.

이처럼 앞서 생성한 token들을 조건으로 다음 token을 하나씩 생성하는 방식을 **autoregressive decoding**이라고 한다. 이때 greedy decoding으로 $j$번째 action token을 선택하는 과정을 수식으로 나타내면 다음과 같다.

$$
\hat{y}_{t,j} = \underset{v \in \mathcal{V}}{\operatorname{arg\,max}}\;p_{\Theta}\!\left(v \mid I_t,\ell,\hat{y}_{t,<j}\right)
$$

여기서 $\mathcal{V}$**는 vocabulary에 속한 token ID의 집합**이고, $\hat{y}_{t,\lt j}$는 같은 시점 $t$에서 $j$번째 위치보다 앞서 생성한 action token들의 sequence이다.

앞서 3.2.2절에서 설명한 것처럼 training 시에는 정답 token들이 모두 주어져 있어 한 번의 forward pass로 여러 위치의 예측을 병렬로 계산할 수 있었다. 반면, **inference 시에는 첫 번째 token을 생성해야 두 번째 token을 예측할 때 사용할 입력이 결정된다.**

그런데 3.2.3절에서는 EOS token까지 포함하여 총 8개 위치에 대해 CE loss를 계산하였다. 그렇다면 inference 시에도 EOS token이 생성될 때까지 기다려야 할까?

공식 코드의 predict_action()에서는 max_new_tokens를 action의 차원 수로 설정한다. 따라서 7D action의 경우 **최대 7개의 token을 생성하며, 7개를 모두 생성하면 EOS token을 추가로 예측하지 않고 생성을 마친다.**

##### 4.3 Action de-tokenization 및 역정규화

앞선 예시에서 다음과 같이 7개의 action token이 생성되었다고 가정하자.

$$
\hat{\mathbf{y}}_t = (31900,31872,31950,31820,31860,31920,31744)
$$

이때 31900이라는 숫자만 보고 로봇의 end-effector를 x축 방향으로 얼마나 이동시켜야 하는지 알 수 있을까?

2절에서 설명했듯이, 첫 번째 token ID는 x축 방향 이동량을 정규화한 값이 **어느 구간에 속하는지**를 나타낸다. 따라서 먼저 **action de-tokenizer를 통해 해당 구간의 중앙값**을 구한다.

예를 들어, 첫 번째 token ID인 31900을 32000에서 빼면 100이다. 이를 0부터 시작하는 index로 바꾸면 99이다. 해당 구간의 양 끝값은 약 $-0.223529$와 $-0.215686$이므로, 중앙값은 약 $-0.219608$이다.

그런데 이 값은 아직 정규화된 값이다. 이를 원래 action의 scale로 변환하기 위해 **학습 시 정규화에 사용했던 데이터셋별, 성분별 통계값을 이용하여 역정규화**한다.

$$
\hat{a}_{t,j}=q_{01,j}+\frac{z_{t,j}+1}{2}\left(q_{99,j}-q_{01,j}\right)
$$

여기서 $z_{t,j}$는 해당 구간의 중앙값이고, $q_{01,j}$와 $q_{99,j}$는 각각 해당 데이터셋에서 $j$번째 action 성분의 1백분위수와 99백분위수이다.

예를 들어, BridgeData V2에서 x축 방향 이동량의 두 통계값은 각각 약 $-0.028727$과 $0.028310$이다. 따라서 앞서 구한 $-0.219608$을 역정규화하면 약 $-0.006472$가 된다.

7개 성분에 대해 predict_action()이 반환하는 값을 정리하면 다음과 같다. 이때 token ID는 설명을 위해 가정한 값이며, 역정규화에는 OpenVLA-7B에 저장된 BridgeData V2의 실제 통계값을 사용하였다.

| Action 성분 | Token ID | 구간의 중앙값 | 반환값 |
| --- | --- | --- | --- |
| Δx | 31900 | −0.219608 | −0.006472 |
| Δy | 31872 | 0.000000 | −0.000424 |
| Δz | 31950 | −0.611765 | −0.013233 |
| Δroll | 31820 | 0.407843 | 0.033707 |
| Δpitch | 31860 | 0.094118 | 0.000559 |
| Δyaw | 31920 | −0.376471 | −0.079045 |
| Gripper | 31744 | 0.996078 | 0.996078 |

여기서 두 번째 성분을 보면 구간의 중앙값은 0인데, 역정규화한 값은 0이 아니다. 왜 그럴까? 정규화된 값이 0이면 역정규화한 값은 두 통계값의 중점이 된다. 즉, **각 성분의 두 통계값이 0을 기준으로 대칭일 때에만 이 중점도 0이 된다.**

한편, BridgeData V2의 gripper 성분은 정규화 대상에서 제외되었으므로, 역정규화를 거치지 않고 구간의 중앙값을 그대로 반환한다.

##### 4.4 Closed-loop robot control

다시 컵을 집는 예시로 돌아가 보자. 시간 $t$에 예측한 action을 수행하여 그리퍼가 컵에 조금 더 가까워졌다고 하자. 그렇다면 그다음에는 어떤 action을 수행해야 할까?

가령 그리퍼가 예상보다 조금 덜 움직였다면, 컵을 잡기 위해서는 그리퍼를 좀 더 이동시켜야 할 것이다. 이때 그리퍼와 컵의 달라진 위치 관계는 **action을 수행한 뒤 새로 촬영한 image**에 담긴다. OpenVLA는 이때의 image observation $I_{t+1}$과 동일한 instruction $\ell$을 입력으로 받아, 다음 action $\hat{\mathbf{a}}_{t+1}$을 예측한다.

여기서 4.2절의 순서와 지금 이야기하는 시간 순서를 구분할 필요가 있다. **7개의 action token은 같은 시점의 하나의 action을 구성한다.** 이들을 생성하는 동안에는 성분의 index $j$가 1부터 7까지 바뀐다. 이후 action을 수행하고 새로운 image를 입력할 때 시간 index가 $t$에서 $t+1$로 바뀐다.

이처럼 매번 로봇이 행동한 결과를 다시 관찰하고, 이를 바탕으로 다음 행동을 결정하는 방식을 **closed-loop control**이라고 한다.

### 5. Experiments

### 6. Limitations

### 7. Questions

##### 7.1 꼭 Autoregressive next-token generation 을 사용해야 하는가?

OpenVLA 는 standard Next-token prediction objective 로 학습되며, Autoregressive 하게, 그리고 teacher forcing을 적용해 next token prediction 을 진행한다. 그런데, 7개 action token 들 간에는 어떠한 시간적 상관관계도 없으며, 그렇다고 상관관계가 아예 없는 것도 아니다. 

그러면, 꼭 autoregressive manner 로 7개 action token 들을 예측하지 않아도 되지 않나? 적어도 $\Delta X$ 안의 x, y, z 이동값들은 서로 따로 병렬화해서 한번에 동시에 생성하거나, robot action 을 예측하는 시점을 묶어서 처리하는 편이 더 좋지 않을까?

언어는 어순이라는 특성이 있으니까 autoregressive 방식으로 다음 단어를 예측하는 것이 자연스럽지만, 근데 7D robot action은 동일한 시점에 수행되는 하나의 행동을 구성하는 값들인데, 굳이 autoregressive 한 방식으로 예측 해야 하는가?

##### 7.2 ddd

Vision encoder를 FT하면 실제로 fine-grained spatial information을 더 잘 표현하게 되는가? 그렇다면 vision encoder의 어느 layer에서, 어떤 형태의 spatial representation이 변화하는가?
