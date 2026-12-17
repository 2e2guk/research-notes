---
title: 'OpenVLA: An Open-Source Vision-Language-Action Model'
slug: openvla-review
description: OpenVLA는 open-source VLM을 기반으로 Open X-Embodiment의 실제 로봇 시연 97만 건으로 학습한 generalist robot manipulation policy이다. 데이터와 parameter를 효율적으로 활용하여 다양한 robot embodiment와 task에 적응시킬 수 있으며, generalist manipulation에서 기존 closed/open-source model과 비교해 강력한 성능을 보여 준다.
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

![](./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2013.22.32.png)

OpenVLA는 사전학습된 Prismatic VLM을 Open X-Embodiment의 실제 로봇 시연 97만 건으로 FT한 **오픈소스 7B VLA**이다.

![](./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2013.30.52.png)

핵심은 **로봇의 행동 예측을 next-token prediction으로 풀었다는 점**이다. 한 시점의 7D action을 각 성분당 하나씩, 총 7개의 action token으로 표현한다.

**현재 image와 자연어 instruction이 주어지면, OpenVLA는 7개의 token을 하나씩 autoregressive하게 예측**한다. 이렇게 생성한 7개의 token을 다시 행동값으로 변환하면 **로봇이 지금 수행할 하나의 action**을 얻을 수 있다.

<figure class="notes-figure-left" style="width: 64%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2013.27.52.png" alt=""><figcaption>(left) WidowX evaluation results</figcaption></figure>

<figure class="notes-figure-right" style="width: 36%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2013.28.14.png" alt=""><figcaption>(right) Google Robot evaluation results</figcaption></figure>

WidowX와 Google Robot에서 추가 FT 없이(out-of-the-box) 29개 task를 평가한 결과, 7B 규모의 OpenVLA는 55B 규모의 RT-2-X보다 **전체 성공률이 16.5%p 높았다.**

그러면 어떤 변화에 특히 잘 대응하였을까? WidowX에서는 배경이나 방해 물체가 달라지거나, 조작할 물체의 크기와 모양이 달라졌을 때 **OpenVLA가 RT-2-X보다 높은 일반화 성능을 보였다.** 반면 Google Robot에서 처음 보는 물체나 지시 등이 주어진 OOD 평가에서는 두 모델의 성공률이 같았다.

![](./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2013.33.55.png)

Franka-Tabletop의 두 task에서는 최종 모델의 DINOv2와 SigLIP 중 **SigLIP만을 vision encoder로 사용한 OpenVLA 변형 모델**을 평가하였다. 이 실험에서 **LoRA**(rank 32)를 적용한 경우, **Full-FT 대비 약 1.4%의 parameter만 학습하고도 비슷한 평균 성공률**을 얻었다.

그러면 실제로 어느 정도의 GPU가 필요할까? 학습에 필요한 GPU 메모리가 163.3 GB에서 59.7 GB로 줄어, **A100 한 장으로도 새로운 task에 맞춰 모델을 FT할 수 있었다.**

***

### **1. Problem setup**

#### 1.1 기존 VLA 모델의 제한적인 접근성

이 논문이 발표될 당시, 기존 주요 VLA 모델들은 대부분 비공개이거나 접근성이 제한되어 있었다. 따라서 외부 연구자가 모델 가중치를 확보하거나, 모델 아키텍처·학습 절차·데이터 구성의 세부 사항을 확인하고 활용하기 어려웠다.

##### **1.1.1 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?**

모델과 학습 구현에 대한 접근성이 제한되면, 연구자는 기존 연구의 결과를 재현하거나 같은 모델을 출발점으로 새로운 방법을 비교·검증하기 어렵다. 구체적으로 다음과 같은 제약이 발생한다.

1. 모델의 architecture, 학습 방법, 데이터 혼합 비율 등을 바꿔 보면서 **어떤**<strong class="cms-color-text tex2jax_ignore" data-color="auto"> 선택이 성능에 </strong>**영향을 주는지 독립적으로 검증하기 어렵다.**
2. 기존 모델을 자신의 연구에 맞게 수정하거나 확장하기 어려워, 필요한 모델과 학습 환경을 별도로 구축해야 하는 부담이 커진다.

따라서 모델 가중치와 학습 절차를 공개하는 것은 다른 연구자가 기존 결과를 재현하고, 비교하고, 확장할 수 있는 기반을 제공한다는 점에서 중요하다.

##### **1.1.2 어떻게 해결하는가?**

OpenVLA는 학습된 모델 가중치와 코드베이스를 공개하고, 논문을 통해 아키텍처·학습 절차·데이터 구성 및 주요 설계 선택을 설명한다. 또한 미세조정과 배포를 위한 구현을 제공하여, 연구자가 공개된 모델을 출발점으로 자신의 환경에 맞게 활용할 수 있도록 한다.

다만, OpenVLA는 기존 pretrained model을 기반으로 만들어진 모델이며, **그 위에서 OpenVLA를 학습하고 활용하는 데 필요한 자료를 공개한다.**

#### **1.2 새로운 로봇 환경에서의 학습 및 배포 비용**

사전학습된 VLA를 새로운 로봇, 환경, 작업에 적용할 때에는 추가적인 adapt가 필요할 수 있다. 이러한 경우, 목표 환경의 로봇 시연 데이터를 이용해 모델을 FT(Fine-Tuning)하고, 실제 하드웨어(로봇)에서 실행할 수 있도록 준비해야 한다.

그러나 기존 VLA 연구에서는 **새로운 조건에 모델을 효과적으로 적응시키고 배포하는 방법, 특히 제한된 계산 자원에서 이를 수행하는 방법이 충분히 검증·정리되지 않았다.**

여기서 새로운 로봇이나 작업이 주어질 때마다 반드시 데이터를 수집하고 미세조정해야 한다는 뜻은 아니다. 기존 모델이 그대로 일반화할 수도 있다. 

OpenVLA가 해결하고자 하는 상황은, **추가 적응이 필요한 상황에서, 어떤 방법으로 데이터와 계산 자원의 부담을 줄이면서 필요한 성능을 얻을 것인가**이다.

##### **1.2.1 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?**

모델이 공개되어 있어도, 자신의 로봇과 작업에 적용하는 데 필요한 데이터·계산 자원·실행 환경의 요구사항이 높으면 실제로 활용하기 어려울 수 있다.

예를 들어 FT에 많은 demonstration data나 GPU 메모리가 필요하면, 제한된 computing resource를 가진 연구자는 모델을 목표 환경에 adapt시키기 어렵다. FT에 성공하더라도 추론에 필요한 메모리나 실행 속도가 사용 가능한 하드웨어의 조건과 맞지 않으면 실제 로봇 제어에 활용하기 어려울 수 있다.

따라서 **모델에 접근할 수 있는가**와 **그 모델을 자신의 환경에서 감당할 수 있는 비용으로 학습하고 실행할 수 있는가**는 별개의 문제다. 공개된 VLA가 실제 연구와 로봇 응용에 활용되려면, 성능뿐 아니라 적응과 실행에 필요한 자원도 함께 검토해야 한다.

##### **1.2.2 어떻게 해결하는가?**

OpenVLA는 사전학습된 모델을 목표 환경의 demonstration data 로 FT하여, 새로운 로봇 셋업과 task에 adapt시키는 효율적인 FT 방법을 평가한다. 이때 FT 자체가 항상 저렴하거나 효율적인 것은 아니므로, 다음 세 가지를 구분하여 검증한다.

1. 데이터 효율성

목표 작업의 비교적 적은 시연 데이터로 OpenVLA를 FT했을 때 얼마나 잘 동작하는지 평가한다. 또한 다른 pretrained policy를 FT하는 방법이나, 목표 작업 데이터만으로 정책을 처음부터 학습하는 방법과 비교한다.

이를 통해 **“사전학습된 OpenVLA를 출발점으로 사용하는 것이 새로운 작업을 학습하는 데 유리한가?”** 를 확인한다. 

2. 파라미터 및 계산 자원 효율적인 FT

전체 파라미터를 학습하는 full FT와, 일부 파라미터만 학습하거나 LoRA를 적용하는 방법들을 비교한다. 각 방법의 로봇 작업 성공률, 학습 대상 파라미터 수, GPU 메모리 요구량을 함께 평가한다.

이를 통해 **“학습 자원의 부담을 줄이면서도 필요한 로봇 수행 성능을 유지할 수 있는가?”** 를 확인한다.

그런데 학습하는 parameter 수를 10분의 1로 줄이면, 학습에 필요한 GPU 메모리도 10분의 1로 줄어들까? 5.3절에서는 Full-FT와 LoRA를 비교하여 이 두 값이 실제로 얼마나 달라지는지 살펴본다.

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

이 글에서는 로봇의 행동을 $[\Delta x, \Delta \theta, g] \in \mathbb{R}^7$으로 나타낸다. 여기서 $\Delta x$는 end-effector의 이동을 제어하는 3개 성분을, $\Delta \theta$는 회전을 제어하는 3개 성분을, $g$는 그리퍼의 열림과 닫힘을 제어하는 1개 성분을 의미한다. 즉, 세 묶음으로 표현되어 있지만, **전체 행동 벡터는 총 7개의 성분으로 구성된다.**

예를 들어, 시간 $t$에서의 행동 벡터를 $a_t$로 표기하면 다음과 같다.

$$
a_t =
\left[
\underbrace{\Delta x_t}_{3},
\underbrace{\Delta \theta_t}_{3},
\underbrace{g_t}_{1}
\right]
\in \mathbb{R}^{7}
$$

수식 아래의 숫자는 각 묶음에 포함된 성분의 개수를 나타낸다. 

이동에 해당하는 $\Delta x_t$는 $x$, $y$, $z$ 방향의 세 성분으로 구성된다. 회전에 해당하는 $\Delta \theta_t$도 세 성분으로 구성되며, RPY 표현을 사용하는 경우, 각각 roll, pitch, yaw에 대응한다. 마지막 $g_t$는 그리퍼를 열거나 닫도록 제어하는 값이다. 예를 들어, BridgeData V2의 시연을 전처리할 때에는 그리퍼를 여는 동작과 닫는 동작을 각각 1과 0으로 표현한다.

즉, **하나의 행동 벡터에는 로봇의 손끝을 어떻게 이동시키고 회전시킬지, 그리고 그리퍼를 어떻게 제어할지가 담겨** 있다.

여기서는 OpenVLA의 architecture를 **여섯 구성 요소**로 나누어 설명한다. 6개 요소 각각이 순차적으로 연결되는 것은 아니다. 각각을 살펴보기 전에, 로봇의 행동을 표현하는 action token이 무엇인지 먼저 알아본다.

##### **Action token**

**LLM에서 token은 텍스트를 표현하고 처리하는 데 사용하는 단위**이다. 

Tokenizer는 입력 텍스트를 token으로 나누고, vocabulary에 정의된 대응 관계에 따라 각 token을 정수 형태의 token ID로 변환한다. 

이후 모델의 embedding layer가 각 token ID에 대응하는 벡터를 가져와, 모델이 처리할 수 있는 representation을 만든다.

Autoregressive LLM은, 입력과 지금까지 생성한 token을 바탕으로 다음 token의 확률 분포를 예측하고, 이 분포를 바탕으로 다음 token을 선택한다. 예를 들어, 4.2절에서 살펴볼 greedy decoding에서는 확률이 가장 높은 token을 선택한다. 선택한 token을 이후 예측의 condition에 포함하면서 이 과정을 반복한다.

**OpenVLA는 이러한 next-token prediction을 로봇의 행동 예측에도 활용**한다. 

이를 위해 **로봇 행동의 각 성분값을 구간으로 이산화**하고, 해당 구간을 기존 언어 모델 vocabulary의 token ID에 대응시킨다. 이렇게 **행동 성분값을 나타내는 데 사용하는 token을 action token**이라고 한다.

즉, **action token은 로봇의 행동값을 언어 모델이 예측할 수 있는 이산적인 기호로 표현**한 것이다. OpenVLA의 7차원 행동 표현에서는 각 성분을 하나의 action token으로 나타내므로, 하나의 행동 벡터는 일곱 개의 action token으로 표현된다.

OpenVLA는 robot action을 7개의 성분으로 표현한다고 했다. 각 dataset에서 **gripper를 제외한 6개 성분별로 1백분위수와 99백분위수를 구하고, 이 두 값 사이의 구간을 [-1, 1]로 정규화**한다. 1백분위수보다 작거나 99백분위수보다 큰 값은 각각의 경계값으로 clipping한다.

이후 action tokenizer가 각 성분의 값에 대응하는 token ID를 구한다.

여기서 7개 성분은 **같은 action token ID 집합을 공유**한다. 그러면 같은 token ID가 첫 번째 위치에 나왔을 때와 두 번째 위치에 나왔을 때, 로봇이 이동할 거리도 같을까? 4.3절에서 각 성분의 값을 복원하면서 다시 살펴보자.

![](./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-11%2001.33.15.png)

##### **1. Action tokenizer**

**Normalized 7D robot action** $\rightarrow$ **Action token ID**

Fig.2 에는 나와 있지 않으며, Training data에 있는 실제 로봇 행동들의 수치값을, action token 으로 바꿔 주는 역할을 한다. 

원 논문에서는 각 성분의 값을 256개 구간으로 이산화한다고 설명한다. 공식 구현에서는 정규화한 성분값마다 1부터 256까지의 번호 중 하나를 부여한다.

이 번호를 $k$라고 하면, **Llama tokenizer의 vocabulary 크기인 32000에서** $k$**를 뺀 값**을 action token ID로 사용한다.

$\text{action token ID} = 32000-k, \qquad k\in\lbrace 1,\ldots,256\rbrace$

이렇게, action token에 별도의 token ID 를 부여하는 것이 아니라, Llama tokenizer vocabulary 의 마지막 256개 token 을 action token 으로 재사용하는 이유는 무엇인가? 

$\rightarrow$ 첫째, 구현이 단순해지기 때문이다. 
$\rightarrow$ 둘째, action token 을 위한 별도의 vocabulary 를 확장할 필요가 없어지고, 기존 LLM의 input embedding, LM head 를 활용하여, 로봇 행동을 next-token prediction 으로 학습할 수 있기 때문이다.

##### **2. Vision Encoder (DINOv2 + SigLIP)**

**OpenVLA image input** $\rightarrow$ **image representation**

OpenVLA는 현재 이미지를 입력으로 받는다. **input image 에서 representation 을 뽑기 위해서, DINOv2와 SigLIP을 결합하여 사용**한다. 이는 OpenVLA의 VLM backbone 인 Prismatic VLM의 구조를 그대로 가져 온 것이다.

input image는, DINOv2, SigLIP image encoder 를 각각 통과해, image representation 을 뽑고, channel-wise 하게 concat 한다. 그리고 MLP projector로, image representation 들을 LLM embedding space 에 mapping 해 준다.

왜 dual image encoder 구조를 채택하는가? 

$\rightarrow$ DINOv2, SigLIP은 서로 다른 방법으로 학습되었다. 

DINOv2는 image 자체를 이용하는 Self-supervised 방법으로 학습해, text label 없이도 image의 구조와 patch-level 시각 정보를 표현하도록 학습하며, 공간적 구조를 잘 포착하는 경향이 있다.

SigLIP은 image, text pair의 대응 관계를 pairwise sigmoid loss로 학습해, language representation 과 연결되는 image representation 및 그 representation 을 추출하는 방법을 학습한다.

**OpenVLA의 dual encoder 구조는, 이렇게 서로 다른 학습 방식으로 얻은 image representation 을 결합해, image 이해 능력을 보완하려는 설계**이다.

##### **3. MLP projector**

**Concatenated image representation** $\rightarrow$ **LLM input image embedding**

Dual vision encoder에서 추출한 **image representation을,** channel-wise concat 한 후에, **LLM의 feature space 로 mapping** 해 준다. 

왜 MLP projector 를 설계하였는가?

$\rightarrow$ image representation 을, LLM input embedding 으로 만들어, LLM이 image representation 도 활용할 수 있도록 하기 위해서이다.

##### **4. Llama tokenizer**

**input 자연어 instruction** $\rightarrow$ **token ID**

OpenVLA 는 입력으로 현재 image, 자연어 instruction 을 받는다. backbone VLM의 LLM 인 Llama의 tokenizer는, **OpenVLA input 자연어 instruction을 Llama tokenizer 의 vocabulary 를 참조해, token ID로 변환**한다.

##### **5. backbone LLM (Llama 2 7B)**

**image embedding, text embedding** $\rightarrow$ **Next token ID**

**backbone LLM**인 Llama 2 7B는 dual vision encoder $\rightarrow$ MLP layer 를 통과해 나온 **image embedding과**, Llama tokenizer $\rightarrow$ embedding matrix 를 통과해 나온 **text embedding을 입력으로 받아**, LLM의 마지막 Layer의 출력 hidden vector 를 LM head 에 넣어 Vocabulary token logit 을 출력하고, 이 logit들을 기반(Softmax 를 취해 Token별 확률분포로 변환)으로, **다음에 올 token 을 Autoregressive 하게 예측**한다. 

**로봇의 다음 행동을 한 번 예측할 때, 생성되는 action token의 개수는 7이다.** (공식 코드에서는 생성할 token의 최대 개수를 7로 제한한다.)

7개 action token 각각은, 7D robot action의 각 성분과 일대일 대응된다.

##### **6. Action De-tokenizer + 역정규화**

**7D action token ID** $\rightarrow$ **7D robot action vector (하나의 행동 예측 시)**

**Action De-tokenizer 는, LLM이 출력한 action token 을 입력으로 받아서, 실제 7D robot action을 반환**한다.

생성된 action token은, 특정 구간을 나타낸다. action de-tokenizer 는 7D action token ID 를 받아서, 각 **action token ID에 해당하는 구간을 찾고, 각 구간의 중앙값으로 변환**한다. 

**이후 역정규화 단계에서, 데이터셋별, 성분별 통계를 이용해, 각 성분에 맞는 원래 행동 scale 로 복원**한다. 마찬가지로 그리퍼 제어 성분은 제외이다.

그러면, 한 번의 7D Robot action vector가 출력으로 나오게 된다.

### 3. Training

이 절에서는 OpenVLA의 학습 과정에서, 어떤 dataset 을 사용하는지, training objective 는 무엇인지, 실제 학습 시 어떤 setup을 사용했는지를 알아본다.

##### 3.1 Training Data

OpenVLA는, 다양한 robot setup에서도 별도의 adaptation 없이 잘 동작하며, 새로운 robot setup 에서도 효율적인 FT를 통해서 잘 adapt 할 수 있어야 한다. 

이를 위해 OpenVLA는 Open X-Embodiment(OpenX)라는 dataset을 사용한다.

**OpenX는, 여러 출처의 robot dataset을 공통된 저장 형식으로 모은 data 모음**이며, 각 dataset 에는, 다양한 task 를 수행한 demonstration trajectory 가 포함되어 있다. task의 정의와 분류 방식은 각 dataset 마다 다르지만, **OpenVLA는 demonstration 에 연결된 자연어 instruction을 작업 조건으로 활용**한다. 

하나의 demonstration trajectory에는 여러 시점의 관찰과 행동이 기록되어 있다. OpenVLA는 각 시점의 image와 instruction을 입력받아, **그 시점에 기록된 하나의 action을 7개의 action token으로 예측**하도록 학습된다.

**OpenX를 OpenVLA training dataset 으로 구성할 때에는, 다양한 robot embodiment , scene, task 를 최대한 잘 포착**할 수 있도록 한다. 

OpenVLA 에서는 다음 기준에 따라서 **OpenX dataset을 정제해, 970K robot demonstration episode** 를 모은다.

1. Training data는 일관된 입출력 형식을 가질 것
$\rightarrow$ 1. manipulation data일 것
$\rightarrow$ 2. 작업 장면을 외부에서 관찰하는 최소 1개 이상의 3인칭 카메라가 존재할 것
$\rightarrow$ 3. single arm의 end-effector 를 기준으로 제어하는 dataset일 것.
2. 최종 training data mixture 는 embodiment, scene, task 전반에 걸쳐, 균형잡힌 혼합 비율을 가져야 할 것
$\rightarrow$ Octo의 training data mixture를 참고하여 각 dataset을 어느 비율로 sampling할지 정하였다. 아래는 **학습 후반에 DROID를 제외하기 전의 혼합 비율**이다. 원 논문 부록 A의 Table 3에 해당한다.

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-11%2013.16.31.png" alt=""><figcaption>Table 3. OpenVLA training data mixture (OpenX)</figcaption></figure>

**OpenVLA 는 이렇게 OpenX dataset을, 상기한 필터링 기준, 혼합 비율을 적용해, 970K demonstration episode 를 구성하며, dataset 혼합 비율을 따라 sampling** 한다. 

다만 data 혼합 비율은 전체 training procedure에서 고정되어 있지는 않았는데, 저자들이 새롭게 추가한, DROID dataset(10%)의 action token prediction accuracy가 학습 내내 낮게 유지되는 경향이 있어, DROID dataset의 다양성을 충분히 학습하려면, 더 큰 모델이나, 더 높은 혼합 비중이 필요하다고 설명하였다. 

최종 모델의 품질을 고려하여, 마지막 1/3 의 학습에선 DROID dataset을 제외하고, 10%의 비율은 나머지 dataset들에 분배하였다. 

##### 3.2 Training objective

**OpenVLA는** pre-trained Prismatic VLM 을 기반으로, image observation과 자연어 instruction 을 입력으로 받아, **demonstration data에 기록된 action 을 예측하도록 학습**한다. 

**OpenVLA는 연속적인 action을 정답 action token 으로 변환하고, teacher forcing을 적용한 next-token prediction과 CE loss 를 이용해 모델을 FT**한다.

이 절에서는 Prismatic VLM을 이용해, OpenVLA 를 학습하는 Full-FT 과정을 설명한다.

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

여기서 $t$는 demonstration의 시간 index이고, 두 번째 아래첨자는 해당 시점의 action을 구성하는 7개 token 중에서 몇 번째 token인지를 나타낸다.

$\mathbf{y}_{t}$의 각 항 $y_{t,j}$ 는 action vector의 각 성분에 해당하는 **정답 token ID**이다. 

OpenVLA는 image, instruction과 함께, **같은 시점의 action을 구성하는 token 중 앞서 위치한 action token들을 조건으로, 다음 action token을 예측**한다.

이때 앞선 action token들의 sequence를 $y_{t,<j}$로 나타내면 다음과 같다.

$$

y_{t,<j} = \left(y_{t,1}, y_{t,2}, \ldots, y_{t,j-1}\right)
$$

이때, **training 시에는, 이전 token 들에, 모델의 예측값 대신 정답 action token 을 사용하며, 이를 teacher forcing** 이라고 한다.

추가로, next-token prediction에 맞게 이전 위치의 출력으로 다음 token을 예측하도록 입력과 정답을 한 칸씩 옮겨 맞추고(shifted right), causal mask를 적용한다. 따라서 각 위치에서는 지금 예측할 정답 token과 그 이후의 token을 참조할 수 없다.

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
p_{\Theta}\left(y_{t,j} \mid I_t, \ell, y_{t,<j}\right)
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

구체적으로, vision encoder를 구성하는 DINOv2와 SigLIP은 각각의 pretrained weight로 초기화한다. 그리고 Prismatic VLM의 checkpoint에서 MLP projector와 Llama 2 7B의 가중치를 불러온다. 이때 checkpoint에 vision encoder의 가중치도 포함되어 있으면 해당 가중치를 불러와 사용한다.

**그러면 로봇의 action을 예측하기 위해 output layer는 새로 초기화**해야 할까?

2절에서 설명했듯이, OpenVLA는 Llama tokenizer의 기존 vocabulary에서 256개의 token ID를 action token으로 재사용한다. 따라서 **기존 LLM의 input embedding과 LM head를 그대로 가져와** 각 action token이 어떤 상황에서 예측되어야 하는지를 로봇의 demonstration data로 학습할 수 있다.

###### 3.3.2 학습 대상 모듈

OpenVLA는 3.1절에서 구성한 OpenX dataset으로 Prismatic VLM을 **Full-FT**한다. 이때 학습되는 모듈은 2절의 구성 요소 중 **② Vision encoder(DINOv2, SigLIP), ③ MLP projector, ⑤ Backbone LLM(Llama 2 7B)이다**.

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

그러면 여기서 말하는 **action token prediction accuracy는 어떻게 측정할까?**

3.2.3절에서는 각 위치에서 정답 token ID에 부여한 확률을 이용하여 CE loss를 계산하였다. 반면, accuracy를 측정할 때는 **vocabulary 전체에서 logit이 가장 큰 token ID가 정답 token ID와 일치하는지**를 확인한다.

이때도 3.2.2절에서 설명한 teacher forcing이 적용된다. 예를 들어, 모델이 첫 번째 action token을 틀렸다고 하자. 이 경우에도 두 번째 action token을 예측할 때는 첫 번째 정답 action token이 주어진다. 따라서 두 번째 token은 맞힐 수 있다.

각 sample이 7개의 action token으로 구성되어 있다고 하자. 이때 계산에 사용한 batch의 크기를 $B$라고 하면, action token prediction accuracy는 다음과 같이 나타낼 수 있다.

$$
\mathrm{Acc}_{\mathrm{action}} = \frac{1}{7B}\sum_{b=1}^{B}\sum_{j=1}^{7}\mathbf{1}\!\left[\hat{y}^{\mathrm{TF}}_{b,j}=y_{b,j}\right]
$$

여기서 $y_{b,j}$는 $b$번째 sample의 $j$번째 정답 action token ID이고,

$\hat{y}^{\mathrm{TF}}_{b,j}$는 teacher forcing을 적용했을 때 해당 위치에서 모델이 가장 높은 logit을 부여한 token ID이다. 두 ID가 일치하면 1, 일치하지 않으면 0으로 계산한다.

3.2.3절에서 CE loss를 계산할 때는 EOS token까지 포함하였다. 하지만 **action token prediction accuracy를 계산할 때는 EOS token을 제외하고 7개의 action token만을 대상으로 한다.**

예를 들어, 20개의 sample에 포함된 140개의 action token 중 133개를 맞히면 accuracy는 95%이다. 만약 틀린 7개의 token이 서로 다른 7개의 sample에서 하나씩 나왔다면, 7개 성분을 모두 맞힌 sample은 20개 중 13개로 65%에 해당한다.

즉, **어떤 단위로 정답을 세느냐에 따라 같은 예측 결과로도 정확도가 달라진다.** 실제 로봇이 ‘컵을 집어라’와 같은 instruction을 얼마나 잘 수행하는지는 로봇이 직접 task를 수행한 결과를 통해 별도로 평가한다.

학습 중에는 두 번째 action token을 예측할 때 첫 번째 정답 action token을 입력으로 줄 수 있었다. 그렇다면 **정답 action token이 주어지지 않는 inference 시에는 무엇을 보고 두 번째 token을 예측할까?** 다음 절에서는 7개의 action token을 어떻게 생성하고, 이를 실제 로봇의 행동으로 변환하는지 살펴보자.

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

여기서 원 논문과 공식 구현을 구분해 보자. 원 논문에서는 각 성분을 256개 구간으로 나눈다고 설명한다. 그런데 공식 구현에서는 양 끝값을 포함해 256개의 경계값을 만들고, 이웃한 두 경계값의 중앙값을 구한다. 그러면 중앙값은 몇 개일까?

**action token ID는 256개이지만, 서로 다른 중앙값은 255개이다.** 마지막 번호에 해당하는 index가 범위를 벗어나면 마지막 구간의 index로 맞춰 준다. 따라서 31745와 31744는 모두 마지막 구간의 중앙값인 약 $0.996078$로 복원된다.

그런데 앞서 31900에서 구한 $-0.219608$은 아직 정규화된 값이다. 이를 원래 action의 scale로 변환하기 위해 **학습 시 정규화에 사용했던 데이터셋별, 성분별 통계값을 이용하여 역정규화**한다.

$$
\hat{a}_{t,j}=q_{01,j}+\frac{z_{t,j}+1}{2}\left(q_{99,j}-q_{01,j}\right)
$$

여기서 $z_{t,j}$는 **해당 구간의 중앙값**이고, $q_{01,j}$와 $q_{99,j}$는 각각 해당 데이터셋에서 $j$번째 action 성분의 1백분위수와 99백분위수이다.

2절에서 같은 token ID가 서로 다른 위치에 나오면 이동 거리도 같을지 질문하였다. 예를 들어, 첫 번째와 두 번째 token ID가 모두 31900이라면 구간의 중앙값은 같다. 하지만 x축과 y축의 이동량을 복원할 때 사용하는 통계값이 서로 다르므로, **실제 이동량까지 같다고 할 수는 없다.**

앞의 예시로 돌아가 보자. BridgeData V2에서 x축 방향 이동량의 두 통계값은 각각 약 $-0.028727$과 $0.028310$이다. 따라서 앞서 구한 $-0.219608$을 역정규화하면 약 $-0.006472$가 된다.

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

4절에서 로봇에게 ‘컵을 집어라’라는 instruction을 주었다. 그런데 테이블 위에 컵이 하나밖에 없었다면, 로봇이 컵을 집었다는 사실만으로 **자연어 instruction을 이해하고 행동했다고 할 수 있을까?**

이번에는 파란색 컵과 분홍색 컵을 함께 두고, 로봇과 물체의 초기 위치는 그대로 둔 채 instruction만 바꿔 보자. ‘파란색 컵을 접시 위에 올려라’라고 했을 때와 ‘분홍색 컵을 접시 위에 올려라’라고 했을 때, 로봇이 집으러 가는 컵도 달라져야 할 것이다.

실제로 저자들은 이와 같은 방법으로 **OpenVLA가 instruction에 따라 조작할 물체를 선택하는지 평가**하였다.

1절에서 제기한 첫 번째 문제는 기존 VLA에 대한 접근성이 제한되어 있다는 것이었다. 저자들은 OpenVLA의 가중치와 학습 코드, 데이터 구성, FT 및 추론에 필요한 도구를 공개하였다. 외부 연구자도 공개된 checkpoint를 출발점으로 동일한 코드를 수정하며 실험할 수 있게 된 것이다. 

그러면 **공개된 모델을 가져와 내 로봇에서 사용하려고 할 때, 어디까지 그대로 사용할 수 있고, 추가로 학습해야 한다면 어느 정도의 데이터와 계산 자원이 필요할까?** 이것이 1절에서 제기했던 두 번째 문제이다.

이 절에서는 추가 FT 없는 일반화 성능, 새로운 환경에서의 데이터 효율성, FT와 추론에 필요한 계산 자원을 차례로 알아본다. 마지막으로 2, 3절에서 설명한 설계 선택들이 실제 성능에 어떤 영향을 주었는지 살펴본다.

##### 5.1 추가적인 FT 없이 다양한 로봇과 task에서 잘 동작하는가?

###### 5.1.1 무엇을 일반화해야 하는가?

3.1절에서 OpenVLA는 여러 로봇의 demonstration을 모은 OpenX dataset으로 학습하였다고 했다. 저자들은 이 중 학습 데이터에 포함된 두 종류의 로봇인 BridgeData V2의 WidowX와 Google Robot에서, 평가할 task에 대한 추가 FT 없이 모델을 실행하였다.

**WidowX**와 **Google Robot**은 실제 로봇 하드웨어의 이름이다. WidowX는 BridgeData V2의 데이터 수집에 사용된 6DoF 로봇 팔이며, Google Robot은 RT-1, RT-2 연구에서 사용된 mobile manipulator이다.

**BridgeData V2**는, WidowX 로봇팔을 이용하여, 다양한 환경과 task 에서 수집한 로봇 행동 dataset이다. 

마찬가지로 Google Robot 을 이용해 수집한 dataset으로는 Fractal 이 있다.

3.1절에서 살펴본 OpenVLA의 training dataset mixture를 다시 보면, DROID를 제외하기 전에는 BridgeData V2와 Fractal이 각각 13.3%, 12.7%의 비중으로 포함되어 있다. 즉, OpenVLA는 학습 과정에서 이미 두 종류의 로봇(WidowX, Google Robot)으로 수집한 demonstration을 접했다. 

저자들은 **이렇게 학습한 OpenVLA를 실제 WidowX와 Google Robot에 연결하여, 평가할 task에 대한 추가 FT 없이 모델을 평가**한다.

논문에서는 이를 **out-of-the-box** 평가라고 한다. 여기서 확인하려는 것은 **학습 과정에서 접했던 로봇을 사용하더라도, 장면이나 요구하는 행동이 달라졌을 때 policy가 얼마나 잘 대응하는가(Generalization 이 얼마나 잘 되는가)이다**. 처음 보는 로봇에 연결해도 그대로 동작하는지는 이 실험만으로 알 수 없다.

예를 들어, BridgeData V2의 특정 싱크대 환경에서 수집한 시연들은 그리퍼가 조작할 물체의 바로 위에 있는 상태에서 시작한다. 그런데 평가에서는 **17개 task 중 16개에서 그리퍼의 출발 위치를 한 곳으로 고정**하였다. 같은 ‘가지를 냄비에 넣어라’라는 task라도, **이제 로봇은 가지가 어디 있는지 파악하고 그 위까지 이동한 뒤 집어야 한다.**

원 논문의 Fig. 7(OpenVLA evaluation setup)과 Fig. 8(원본 BridgeData V2)을 비교하면 이 차이를 볼 수 있다.

<figure class="notes-figure-left" style="width: 43%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2003.04.53.png" alt=""><figcaption>fig.7 OpenVLA evaluation data 일부. gripper의 출발 위치를 고정한다.</figcaption></figure>

<figure class="notes-figure-right" style="width: 57%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2001.50.04.png" alt=""><figcaption>fig.8 Orig. BridgeData V2. gripper의 출발 위치는 조작 대상 물체 바로 위이다.</figcaption></figure>

저자들은 각 방법에 동일한 task와 초기 상태를 주고, 4.4절(closed loop robot control)에서 살펴본 것처럼 관찰과 행동을 반복시켰다. 이렇게 **하나의 초기 상태에서 policy를 실행해 task 수행 결과를 평가하는 한 번의 시도를 rollout**이라고 한다.

그렇다면 앞서 예로 든 두 컵의 경우에는 어떤 결과를 얻었을까?

동일한 초기 배치 5개에서 파란색과 분홍색 컵을 각각 지시하여 총 10번 평가하였다. 지정한 컵을 접시 위에 놓으면 1점, 올바른 컵을 향해 움직였지만 task를 완수하지 못하면 0.5점이다. 이때 **OpenVLA는 10점 만점에 9.5점, RT-2-X는 8.5점**을 받았다.

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2001.52.56.png" alt=""><figcaption>Table 4 (Appendix B.1.3). 채점 기준은 Appendix B.1.1 참조.</figcaption></figure>

따라서 이 실험에서는 목표 물체를 올바르게 선택했는지와, 실제로 그 물체를 집어 접시 위에 놓았는지가 모두 점수에 반영된다. 이하 논문의 success rate를 읽을 때도 일부 task에는 이처럼 부분 점수가 있다는 점에 유의하자.

###### 5.1.2 기존 generalist robot policy들과 비교하면 어떨까?

비교 대상은 OpenX의 일부 데이터로 처음부터 학습한 RT-1-X와 Octo, 그리고 인터넷 데이터로 사전학습된 모델을 활용한 비공개 VLA인 RT-2-X이다. WidowX에서는 17개 task를 10회씩, Google Robot에서는 12개 task를 5회씩 평가하였다.

| Policy | \# Parameter | WidowX 170회 | Google Robot 60회 |
| --- | --- | --- | --- |
| RT-1-X | 35M | 18.5% | 33.3% |
| Octo | 93M | 20.0% | 26.7% |
| RT-2-X | 55B | 50.6% | 78.3% |
| OpenVLA | 7B | 70.6% | 85.0% |

원 논문의 Fig. 3, 4와 부록 B의 Table 4, 6을 정리한 결과이다. OpenVLA와 RT-2-X의 차이는 WidowX에서 20.0%p, Google Robot에서 6.7%p이다. 그렇다면 **초록에서 이야기한 16.5%p는 어디에서 나온 값일까?**

<figure class="notes-figure-left" style="width: 64%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2002.14.03.png" alt=""><figcaption>(fig.3) BridgeData V2 WidowX robot evaluation tasks and results.</figcaption></figure>

<figure class="notes-figure-right" style="width: 36%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2002.15.34.png" alt=""><figcaption>(fig.4) Google Robot evaluation results</figcaption></figure>

<figure class="notes-figure-left" style="width: 45%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2010.29.55.png" alt=""><figcaption>(Table 4). Detailed BridgeData V2 WidowX evaluation tasks</figcaption></figure>

<figure class="notes-figure-right" style="width: 55%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2010.30.33.png" alt=""><figcaption>(Table 6). Detailed Google Robot evaluation results</figcaption></figure>

부록에서 task별 점수를 합산해 보면 **OpenVLA는 WidowX에서 120점, Google Robot에서 51점을 얻었다. RT-2-X는 각각 86점, 47점**을 얻었다. 두 로봇에서 얻을 수 있는 총 230점을 기준으로 차이를 계산하면 다음과 같다.

$$
\frac{(120+51)-(86+47)}{170+60}\times 100 \simeq 16.5
$$

즉, **두 환경을 합쳐 OpenVLA는 약 74.3%, RT-2-X는 약 57.8%이다**. 로봇별 평가 횟수가 다르므로, 두 로봇의 success rate를 단순 평균한 결과와는 차이가 난다.

그러면 어떤 조건에서 성능 차이가 크게 나타났을까? Fig. 3의 WidowX 결과를 일반화 유형별로 나눠 보자.

| 평가 항목 | 달라지는 조건 | RT-2-X | OpenVLA |
| --- | --- | --- | --- |
| Visual Generalization | 배경, 방해 물체, 물체의 외관 | 52.0% | 87.0% |
| Motion Gen. | 물체의 위치와 방향 | 55.0% | 60.0% |
| Physical Gen. | 물체의 크기와 모양 | 26.7% | 76.7% |
| Semantic Gen. | 처음 접하는 대상, 지시, 개념 | 38.8% | 36.3% |
| Language grounding | 같은 장면에서 지시한 대상 | 85.0% | 90.0% |

가장 큰 차이가 난 항목은 **physical generalization**이다. 예를 들어, 이 환경의 시연에서 다뤘던 물체보다 훨씬 작고 얇은 AAA 건전지를 들어 올리는 task에서 OpenVLA는 10점 중 7점, RT-2-X는 2점을 얻었다.

반면 semantic generalization에서는 RT-2-X의 평균이 조금 더 높았다. 저자들은 **RT-2-X가 더 많은 인터넷 데이터로 사전학습되었고, 로봇 행동 데이터로 FT할 때도 인터넷 데이터를 함께 사용하여 기존 지식을 더 잘 유지했을 가능성을 제시**하였다. 두 모델은 데이터와 구조가 함께 달라지므로 인터넷 데이터를 함께 학습한 효과만을 따로 확인하려면 추가 실험이 필요하다.

Google Robot의 경우에는 학습 조건과 유사한 in-distribution(ID) task 5개에서 OpenVLA가 88%, RT-2-X가 72%를 기록했다. 반면 배경이나 물체, 지시 등이 달라진 out-of-distribution(OOD) task 7개에서는 **두 모델 모두 35회 중 29회 성공**하였다. 저자들도 Google Robot에서는 두 VLA의 평균 성공률에 대한 오차 막대가 겹치는 점을 고려해 비슷한 성능을 보였다고 해석하였다.

여기서 한 가지 더 생각해 보자. OpenVLA와 RT-2-X의 총점 차이 38점 중 34점은 WidowX에서, 나머지 4점은 Google Robot의 ID task에서 나왔다. WidowX에서 성공률 차이가 가장 컸던 항목은 physical generalization이었다. 그러면 **두 모델의 총점 차이에 가장 크게 기여한 항목도 physical generalization일까?**

Physical generalization에서는 성공률 차이가 50.0%p였고, 30회 평가에서 15점 차이가 났다. Visual generalization에서는 성공률 차이가 35.0%p로 더 작았지만, 50회 평가한 결과 총점 차이는 오히려 17.5점으로 더 컸다.

즉, **전체 38점 차이 중 32.5점(약 85.5%)이 WidowX의 두 항목에서 나왔다.** 그러면 OpenVLA가 특히 WidowX에서 높은 성능을 보인 이유는 무엇일까? 5.5절에서 학습 데이터와 vision encoder를 바꾼 실험을 통해 다시 살펴보자.

##### 5.2 새로운 robot setup과 task에 적은 수의 시연으로 adapt할 수 있는가?

###### 5.2.1 OpenVLA를 FT하는 것과 목표 task의 데이터만으로 학습하는 것

5.1절에서는 학습된 모델을 그대로 사용하였다. 이번에는 내 로봇에서 수행하고 싶은 task에 대한 demonstration을 직접 수집할 수 있다고 하자. 이때 **어떤 모델을 출발점으로 사용하느냐에 따라 같은 수의 demonstration으로 얻을 수 있는 성능이 달라질까?**

저자들은 두 가지 Franka 환경에서 7개 task에 대해 task별로 10\~150개의 demonstration을 수집하였다. 고정된 테이블에 로봇팔을 설치한 Franka-Tabletop은 5 Hz, 이동식 책상 위에 설치한 Franka-DROID는 15 Hz의 controller를 사용하였다. 이 값은 각 환경의 제어 주파수이다.

Franka-Tabletop에서는 당근을 그릇에 넣기, 옥수수를 냄비에 붓기, 냄비를 바로 세우기와 같이 지시가 하나로 고정된 task와, 세 물체 중 지시한 물체를 접시 위에 올리거나 쓰러뜨리거나 수건으로 덮는 task를 구분하였다. 

Franka-DROID에서는 솔로 물체 3개를 쓰레받기에 쓸어 담는 Wipe Table을 평가하였다.

여기서 먼저 비교해 볼 두 모델은 OpenVLA와 OpenVLA (scratch)이다. 이름만 보면 후자는 모든 가중치를 무작위로 초기화했을 것 같지만, **두 모델 모두 3.3.1절에서 설명했던 사전학습된 Prismatic VLM을 출발점으로 사용**한다.

OpenVLA (scratch)는 Prismatic VLM을 **바로 목표 task의 demonstration으로 FT**한다.

OpenVLA는 **먼저 Prismatic VLM을 OpenX로 학습한다. 이후 이렇게 학습한 OpenVLA를 동일한 목표 task의 demonstration으로 다시 Full-FT**한다.

따라서 두 모델을 비교하면 **새로운 task를 학습하기 전에 여러 로봇의 행동을 미리 학습해 둔 것이 얼마나 도움이 되는지** 확인할 수 있다.

이 외에도 저자들은 Octo를 FT하거나, 목표 task의 데이터로 Diffusion Policy를 처음부터 학습하였다. 이때 기본 Diffusion Policy는 두 시점의 이미지와 로봇 자체의 상태 정보를 입력받는다. 그리고 절대 좌표를 이용해 여러 시점의 action을 한 번에 예측하고, 그중 일부를 연속으로 실행한다. **이처럼 여러 시점에 걸친 action을 묶어 예측하는 것을 action chunking**이라고 한다. OpenVLA가 한 시점의 7개 성분을 예측하는 것과는 예측 대상이 다르다.

반면 4절에서 살펴본 OpenVLA는 현재 이미지 한 장을 이용해 한 시점의 상대적인 움직임을 예측한다. 이에 따라 저자들은 Diffusion Policy에서도 과거 관찰, 로봇 상태 입력, action chunking을 빼고 한 시점의 상대적인 움직임을 예측하도록 맞춘 Diffusion Policy (matched)를 추가로 비교하였다.

###### 5.2.2 어떤 task에서 차이가 발생했을까?

원 논문의 Fig. 5와 부록 B.3의 Table 7을 정리하면 다음과 같다. 

각 방법마다 Franka-Tabletop에서 99회, Franka-DROID에서 30회 평가하였다. 

두 환경 모두 시연과 비슷한 ID 조건과 물체나 배경 등을 바꾼 OOD 조건을 포함한다. (Fig. 10, 11)

| 학습 방법 | Tabletop | DROID | 전체 |
| --- | --- | --- | --- |
| Diffusion Policy | 48.5% | 35.0% | 43.4% |
| Diffusion Policy (matched) | 43.4% | 26.7% | 37.1% |
| Octo FT | 43.4% | 38.3% | 41.5% |
| OpenVLA (scratch) | 43.4% | 21.7% | 35.2% |
| OpenVLA FT | 67.2% | 58.3% | 63.8% |

<figure class="notes-figure-left" style="width: 68%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2010.59.58.png" alt=""><figcaption>(Fig. 5) Adapting to new robot setups (OpenVLA (scratch) vs. OpenVLA)</figcaption></figure>

<figure class="notes-figure-right" style="width: 32%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2011.01.43.png" alt=""><figcaption>(Table 7, 8) 위는 새로운 robot setup과 task에 대한 adaptation 결과이고, 아래는 5.3절에서 살펴볼 FT 방법별 실험 결과이다.</figcaption></figure>

<figure class="notes-figure-left" style="width: 47%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2011.08.42.png" alt=""><figcaption>(Fig 10 partial). Franka-Tabletop FT tasks. 지칭하는 대상이 명확하고 하나인, Narrow Single-instruction tasks(위쪽) 과, 지칭하는 대상이 여러 개인 Diverse Multi-instruction tasks(아래쪽) 두 가지 task 가 있다.</figcaption></figure>

<figure class="notes-figure-right" style="width: 53%"><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2011.07.57.png" alt=""><figcaption>(Fig 11). Franka-DROID FT tasks. OOD에는 학습 시 보지 못한 distractor 가 존재한다.</figcaption></figure>

먼저 OpenVLA와 OpenVLA (scratch)를 비교하면, OpenX를 먼저 학습(OpenVLA)했을 때 Tabletop에서는 43.4%에서 67.2%로, DROID에서는 21.7%에서 58.3%로 성능이 향상되었다.

그런데 전체 평균만 보면 한 가지 놓치기 쉬운 부분이 있다. **OpenVLA를 FT하는 것이 모든 task에서 가장 좋은 선택이었을까?**

예를 들어, 50개의 시연으로 옥수수를 냄비에 붓는 동작을 학습한 경우, ID와 OOD를 합친 점수는 Diffusion Policy가 93.3%, OpenVLA가 53.3%였다. 저자들도 **정교한 동작을 반복해야 하는 일부 task에서 Diffusion Policy의 움직임이 더 부드럽고 정밀했다고 보고**하였다.

이번에는 세 물체 중 지시한 물체를 접시 위에 올리는 task를 보자. 각 방법에 동일한 150개의 시연을 사용했을 때 Diffusion Policy는 19.4%, OpenVLA (scratch)는 16.7%, OpenVLA는 69.4%였다. 평가할 때 세 물체를 모두 처음 보는 물체로 바꾼 OOD 조건에 한정해도 각각 8.3%, 33.3%, 58.3%였다.

그렇다고 여러 물체가 등장하는 모든 task에서 OpenVLA가 가장 좋았던 것도 아니다. 지시한 물체를 수건으로 덮는 task에서는 Octo가 91.7%, OpenVLA가 50.0%를 기록했다. OpenVLA의 특징은 **각 task의 ID와 OOD를 합쳐 보았을 때, 비교한 방법 중 유일하게 7개 task 모두에서 50% 이상의 점수를 얻었다는 것**이다.

여기서 초록에 제시된 Diffusion Policy 대비 20.4%p 차이도 확인할 수 있다. Tabletop에서는 한 번에 최대 1점을 주지만, Wipe Table에서는 3개를 모두 쓸어 담으면 2점, 1\~2개만 담으면 1점, 하나도 담지 못하면 0점을 준다. 따라서 129회 평가의 총 배점은 99 + 30 × 2 = 159점이다.

부록 B.3의 배점과 Table 7의 결과로 환산하면, **OpenVLA는 Tabletop에서 66.5점, DROID에서 35점을 얻었고, Diffusion Policy는 각각 48점과 21점**을 얻었다.

$$
\frac{(66.5+35)-(48+21)}{99+30\times 2}\times 100 \simeq 20.4
$$

이와 같이 배점을 합산하여 계산하면 Fig. 5의 전체 평균과 일치한다.

여기서 말하는 **데이터 효율성**의 범위도 짚고 넘어가자. 이 실험은 목표 task별로 확보한 시연이 적을 때 어떤 방법이 더 좋은 성능을 내는지 보여 준다. 냄비 세우기에는 10개, 물체를 접시에 올리기에는 150개의 시연을 사용하였다. 서로 다른 task이므로 이 결과만으로 동일한 성공률에 도달하기 위해 필요한 시연 수가 몇 배 줄었는지까지 구할 수는 없다.

###### 5.2.3 실제 로봇의 시연으로 학습한 OpenVLA를 simulation의 시연으로 FT하면 어떨까?

부록 E에서는 LIBERO benchmark를 이용해 이 질문을 다룬다. 5.1.1절에서 WidowX는 로봇팔의 이름이고, BridgeData V2는 이 로봇팔로 수집한 demonstration을 모은 dataset이라고 했다. 그러면 LIBERO는 어느 쪽에 해당할까?

LIBERO에서는 simulation에 구현된 Franka Panda 로봇팔을 사용한다. 각 task에 대해 사람이 이 로봇팔을 조작한 demonstration과 함께, 학습한 policy를 실행해 볼 수 있는 환경과 초기 상태, task의 성공 여부를 판단하는 기준까지 제공한다.

예를 들어, LIBERO-Object에는 ‘우유를 집어 바구니에 넣어라’라는 task가 있다. 학습 시에는 사람이 우유를 집어 바구니에 넣을 때 각 시점에서 어떤 action을 취했는지 시연을 통해 알 수 있다. 그러면 평가 시에도 시연에 기록된 action을 얼마나 정확히 예측하는지 측정할까?

평가 시에는 4.4절에서 살펴본 것처럼, 모델이 예측한 action으로 로봇팔을 움직이고 달라진 장면을 다시 관찰한다. 이때 시연과 조금 다른 경로로 로봇팔을 움직이더라도, 우유가 바구니 안에 들어가면 성공이다. 이처럼 **여러 policy가 동일한 조건에서 주어진 task를 얼마나 잘 수행하는지 비교할 수 있도록 만든 것이 LIBERO benchmark이다.**

LIBERO에서는 관련된 task들을 하나의 task suite로 묶는다. LIBERO의 전체 130개 task 중 OpenVLA 논문의 부록 E.1에서는 네 가지 suite에 속한 40개 task를 사용하였다. 각 suite에서 무엇이 달라지는지 실제 instruction과 함께 살펴보자.

| Task suite | 어떤 점이 달라지는가? | Task 예시 |
| --- | --- | --- |
| Spatial | 같은 물체들의 배치와 위치 관계 | 쿠키 상자 옆의 검은 그릇을 접시 위에 올려라. |
| Object | 같은 배치에서 조작할 물체의 종류 | 우유를 집어 바구니에 넣어라. |
| Goal | 같은 물체와 배치에서 수행할 행동의 목표 | 수납장의 가운데 서랍을 열어라. |
| Long (LIBERO-10) | 여러 동작을 조합해야 하는 복합적인 목표 | 레인지를 켜고 그 위에 모카포트를 올려라. |

LIBERO를 처음 제안한 논문에서는 여러 task를 순차적으로 학습할 때 이전에 학습한 지식을 얼마나 잘 활용하고 유지하는지 연구하였다. 이번 실험에서 확인하고자 하는 것은 **실제 로봇의 시연으로 학습한 OpenVLA를 각 suite의 시연으로 추가 FT했을 때, simulation에서 해당 task들을 얼마나 잘 수행하는가**이다.

각 suite에는 10개의 task가 있고, task마다 50개씩 시연이 제공된다. 저자들은 로봇팔이 거의 움직이지 않고 gripper의 상태도 변하지 않는 action을 제거하였다. 또한 시연을 simulation에서 다시 실행해 보았을 때 task를 완수하지 못한 경우에는 해당 시연을 학습에서 제외하였다.

그러면 하나의 OpenVLA를 40개 task의 시연으로 한꺼번에 FT한 것일까?

저자들은 **각 suite마다 모델을 따로 학습**하였다. 예를 들어, 아래 표의 Spatial과 Object에서 사용한 OpenVLA는 같은 checkpoint에서 출발하였지만, 각각 Spatial의 시연과 Object의 시연으로 FT한 모델이다. 이때 OpenVLA에는 5.3절에서 살펴볼 LoRA를 rank 32로 적용하였다.

각 suite에서 세 방법 모두 동일한 시연과 고정된 외부 카메라의 image를 사용하였다. 각 방법을 suite별로 3개의 random seed에서 500회씩, 총 1,500회 평가하였다. 원 논문 부록 E.2의 Table 12에서 평균 성공률만 정리하면 다음과 같다.

| Task suite | Diffusion Policy | Octo FT | OpenVLA FT |
| --- | --- | --- | --- |
| Spatial | 78.3% | 78.9% | 84.7% |
| Object | 92.5% | 85.7% | 88.4% |
| Goal | 68.3% | 84.6% | 79.2% |
| Long | 50.5% | 51.1% | 53.7% |
| 평균 | 72.4% | 75.1% | 76.5% |

네 개 suite의 평균 성공률을 보면 OpenVLA가 76.5%로 가장 높았다. 그런데 각 suite에서도 모두 가장 높은 성공률을 기록하였을까?

Spatial과 Long에서는 OpenVLA가 가장 높았지만, Object에서는 Diffusion Policy가, Goal에서는 Octo를 FT한 모델이 가장 높았다. 예를 들어, 앞서 우유를 집어 바구니에 넣는 task가 포함된 Object에서는 Diffusion Policy가 92.5%, OpenVLA가 88.4%였다. 이때 88.4%는 Object에 속한 10개 task를 함께 평가한 결과이다.

즉, **실제 로봇의 시연으로 학습한 OpenVLA를 각 suite의 시연으로 추가 FT하였을 때, simulation에서도 주어진 task들을 수행할 수 있었다.** 그렇다면 5.1절의 out-of-the-box 평가처럼 추가 FT 없이 바로 OpenVLA를 실행해도 76.5%의 성공률을 얻을 수 있을까? Table 12에서는 추가 FT를 마친 모델을 평가하였으므로, 이 결과만으로는 알 수 없다.

##### 5.3 모델의 일부 parameter만 학습해도 성능을 유지할 수 있는가?

5.2절에서는 목표 task에 대한 시연이 적더라도 OpenVLA를 FT하면 좋은 성능을 얻을 수 있음을 확인하였다. 그런데 저자들은 이때 task 하나를 Full-FT하는 데 A100 GPU 8장을 사용해 5\~15시간을 학습하였다. **시연을 적게 수집해도 된다는 것과, 적은 계산 자원으로 학습할 수 있다는 것은 별개의 문제**이다.

여기서 원 논문 10페이지의 각주 4를 먼저 확인할 필요가 있다. **5.3절과 5.4절의 실험에는 SigLIP만을 vision encoder로 사용하고, Octo와 동일한 더 작은 OpenX mixture로 사전학습한 OpenVLA 변형 모델**을 사용하였다. 따라서 아래의 메모리와 성능 수치는 이 모델에서 측정한 값이다.

###### 5.3.1 어느 부분을 학습할 것인가?

3.3.2절에서는 Prismatic VLM을 OpenX로 학습할 때 어떤 모듈에 gradient가 전달되는지 살펴보았다. 이번에는 이미 로봇의 행동을 학습한 VLA를 새로운 환경에 맞춰 FT할 때, 어느 부분의 가중치를 업데이트할지 달리해 본다.

Last layer only는 마지막 Transformer layer와 token embedding matrix를 학습한다. 

Frozen vision은 vision encoder를 고정하고 나머지를 학습한다. 

Sandwich는 last layer only에서 학습 대상에 vision encoder를 추가한다.

그러면 학습하는 layer의 수를 줄이는 것 외에도 업데이트할 parameter 수를 줄일 방법이 있을까?

**LoRA는 기존 가중치를 고정한 채, 학습을 통해 가중치에 더할 변화량을 두 개의 작은 행렬의 곱으로 표현**한다. 이때 두 행렬 사이의 차원이 rank이다. 저자들은 모델의 모든 linear layer에 LoRA를 적용하고 rank를 32와 64로 바꿔 비교하였다.

###### 5.3.2 성능과 학습 자원은 얼마나 달라졌을까?

Franka-Tabletop에서 당근을 그릇에 넣는 task와 지시한 물체를 접시 위에 올리는 task를 선정하였다. 각각 시연 50개와 150개를 사용했으며, ID와 OOD를 합쳐 방법별로 총 33회 평가하였다. 아래는 원 논문 Table 1과 appendix의 Table 8에 해당한다.

| FT 방법 | 평균 성공률 | 학습 parameter 수 | 학습 VRAM |
| --- | --- | --- | --- |
| Full FT | 69.7 ± 7.2% | 7,188.1M | 163.3 GB |
| Last layer only | 30.3 ± 6.1% | 465.1M | 51.4 GB |
| Frozen vision | 47.0 ± 6.9% | 6,760.4M | 156.2 GB |
| Sandwich | 62.1 ± 7.9% | 914.2M | 64.0 GB |
| LoRA (rank 32) | 68.2 ± 7.5% | 97.6M | 59.7 GB |
| LoRA (rank 64) | 68.2 ± 7.8% | 195.2M | 60.5 GB |

± 뒤의 값은 표준오차이다. VRAM은 **batch size 16**을 기준으로 보고한 값이며, Full FT와 Frozen vision은 FSDP를 이용해 GPU 2장에 나눠 측정하였다.

먼저 Frozen vision과 Sandwich를 비교해 보자. Frozen vision은 6,760.4M개의 parameter를 학습했음에도 성공률이 47.0%였다. 오히려 vision encoder를 포함하여 914.2M개만 학습한 Sandwich의 성공률은 62.1%였다. 학습할 parameter를 줄일 때 **몇 개를 학습하는지와 함께 어느 부분을 학습하는지도 중요하다**는 것을 알 수 있다.

LoRA는 rank를 32에서 64로 늘리면 학습하는 parameter 수가 2배가 되지만, 두 설정의 평균 성공률은 68.2%로 같았다. 저자들은 이 결과를 바탕으로 **rank 32를 기본값으로 권장**하였다.

그러면 LoRA(rank 32)를 적용하였을 때 Full FT와 비교하여 성공률은 얼마나 달라졌을까? LoRA를 적용하였을 때 학습한 parameter 수는 97.6M으로, Full FT의 7,188.1M에 비해 약 1.4% 수준이다. 그런데 두 task에서의 평균 성공률은 Full FT가 69.7%, LoRA가 68.2%로, **두 방법의 차이는 1.5%p에 그쳤다.**

학습에 필요한 VRAM은 163.3 GB에서 59.7 GB로 줄어 Full FT의 약 36.6% 수준이다. 저자들은 **LoRA로 A100 한 장에서 10\~15시간 안에 FT할 수 있었고, 계산 자원 사용량이 약 1/8로 감소했다고 보고**하였다. 학습 parameter 수, GPU 메모리, 학습에 걸린 시간이 각각 같은 비율로 감소하는 것은 아니다.

##### 5.4 추론에 필요한 GPU 메모리를 줄여도 실제 로봇은 잘 동작할까?

###### 5.4.1 Weight precision에 따라, 추론 메모리와 성공률은 어떻게 달라지는가?

이제 OpenVLA를 실제 로봇에서 실행한다고 하자. 이때 가중치 하나를 표현하는 데 사용하는 bit 수를 줄이면 GPU 메모리를 절약할 수 있다. 그런데 수치의 정밀도가 낮아지면 예측한 action도 부정확해지지 않을까?

저자들은 BridgeData V2의 8개 task에서 각 10회씩, 정밀도별로 총 80회 로봇을 실행하였다. 원 논문의 Table 2와 부록의 Table 5를 보면 흥미로운 결과가 있다.

| 가중치 정밀도 | 추론 VRAM | 평균 성공률 |
| --- | --- | --- |
| bfloat16 | 16.8 GB | 71.3 ± 4.8% |
| int8 | 10.2 GB | 58.1 ± 5.1% |
| int4 | 7.0 GB | 71.9 ± 4.7% |

4-bit로 양자화하였을 때는 GPU 메모리가 절반 이하로 줄었고, 평균 성공률은 bfloat16과 비슷하였다. 그런데 오히려 8-bit로 양자화했을 때 성공률이 가장 낮았다.

3.3.3절에서 설명한 action token prediction accuracy를 확인해 보면 어떨까? 원 논문 각주 5에 따르면 학습 데이터로 offline 평가를 했을 때 세 방식의 token accuracy는 비슷하였다. 그렇다면 실제 로봇을 움직였을 때는 왜 차이가 발생했을까?

###### 5.4.2 예측한 action이 달라진 것일까? 아니면 action을 전달하는 시점이 달라진 것일까?

4.4절의 컵 예시로 돌아가 보자. 그리퍼가 컵을 향해 움직이는 중에 카메라로 image를 촬영했다고 하자. 모델이 다음 action을 계산하는 동안에도 그리퍼가 움직이고 있다면, 계산한 action을 전달할 때에는 이미 그리퍼와 컵의 위치 관계가 달라져 있을 수 있다.

BridgeData V2의 시연은 5 Hz의 non-blocking controller로 수집하였다. 그런데 평가에 사용한 A5000 GPU에서 int8은 초당 약 1.2개, int4는 약 3개의 action을 예측하였다. 이를 시간으로 바꾸어 보면 시연에서는 약 0.2초 간격으로 명령이 주어졌지만, int8은 약 0.83초, int4는 약 0.33초에 한 번씩 새 action을 계산할 수 있다.

Fig. 6에서 저자들은 **여러 GPU에서 8-bit 양자화 연산에 따른 추가 비용으로 추론이 느려졌다**고 설명한다. 

반면 **4-bit에서는 GPU 메모리에서 옮겨야 하는 데이터의 양이 더 줄어 이 비용을 상쇄할 수 있었다**고 보았다.

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-15%2011.55.05.png" alt=""><figcaption>(Fig. 6) OpenVLA inference speed for various quantization precisions and GPUs</figcaption></figure>

이에 따라 저자들은 **8-bit에서 성공률이 하락한 주된 이유가 추론 속도 저하로 인해 학습 시와 실제 제어 시의 동작이 달라졌기 때문**이라는 가설을 세웠다.

이 가설을 어떻게 검증할 수 있을까? 부록 D.4에서는 한 action의 실행이 완전히 끝난 뒤 다음 action을 예측하는 blocking control로 바꿔 같은 8개 task를 다시 평가한다. 이렇게 하면 다음 명령을 계산하는 동안 이전 명령에 따라 로봇이 계속 움직이는 영향을 줄일 수 있다.

| 가중치 정밀도 | Non-blocking (Table 2) | Blocking (Table 11) |
| --- | --- | --- |
| bfloat16 | 71.3% | 70.0 ± 5.1% |
| int8 | 58.1% | 74.4 ± 4.9% |
| int4 | 71.9% | 68.8 ± 5.2% |

Blocking control을 적용하자 int8에서 관찰되었던 성능 저하가 사라졌다. 

추론 속도와 제어 방식의 상호작용이 실물 성능에 영향을 주었다는 저자들의 가설을 뒷받침하는 결과이다.

3절에서 학습한 것은 주어진 관찰에서 다음 action token을 예측하는 방법이었다. 그런데 4절에서처럼 로봇이 자신의 행동 결과를 다시 관찰하는 상황에서는 **어떤 action을 예측했는지와 함께 그 action을 언제 실행했는지**도 이후의 관찰과 task 성공 여부에 영향을 준다.

##### 5.5 OpenVLA의 어떤 설계가 성능 향상에 기여했을까?

5.1절에서 OpenVLA는 RT-2-X보다 parameter 수가 적음에도 WidowX에서 더 높은 성공률을 보였다. 저자들은 **그 이유로 더 크고 다양한 로봇 학습 데이터, 데이터 전처리, 그리고 DINOv2와 SigLIP을 결합한 vision encoder를 제시**하였다.

그런데 두 모델은 이 조건들이 동시에 다르다. 예를 들어 OpenVLA와 RT-2-X의 성공률만 비교해서는 DINOv2를 추가했을 때 성능이 얼마나 향상되었는지 알 수 없다. 이를 확인하기 위해 **비교하고자 하는 조건을 하나씩 바꿔 본 실험**들을 살펴보자.

###### 5.5.1 다른 로봇의 시연도 WidowX의 행동을 학습하는 데 도움이 될까?

3.1절에서 OpenVLA는 970K개의 로봇 시연으로 학습했다고 하였다. 저자들이 비교한 RT-2-X의 로봇 학습 데이터는 350K개였다. 그러면 평가할 로봇이 WidowX로 정해져 있더라도 여러 로봇의 시연을 함께 학습하는 것이 유리할까?

부록 D.1과 D.2의 Table 9에서는 학습 데이터와 vision encoder 구성이 다른 세 모델을 비교하였다. 5.1절의 WidowX 17개 task 중 8개만 선정하여 모델별로 80회 평가한 결과이다.

| 모델 | 로봇 학습 데이터 | Vision encoder | 평균 성공률 |
| --- | --- | --- | --- |
| OpenVLA | OpenX mixture | DINOv2 + SigLIP | 76.3 ± 4.8% |
| OpenVLA-Bridge | BridgeData V2 | DINOv2 + SigLIP | 45.6 ± 5.6% |
| OpenVLA-Bridge-SigLIP | BridgeData V2 | SigLIP | 40.6 ± 5.5% |

먼저 첫 번째와 두 번째 행을 비교하자. 동일한 Prismatic VLM을 기반으로 BridgeData V2만 학습했을 때는 45.6%, BridgeData V2를 포함한 OpenX mixture로 학습했을 때는 76.3%였다.

이는 5.2절에서 관찰했던 결과와 연결된다. 여러 로봇의 행동을 함께 학습한 것이 **추가 FT 없이 WidowX를 제어할 때와, 새로운 Franka task를 학습하기 위한 초기 가중치로 사용할 때** 모두 도움이 되었다.

다만 OpenX를 사용하면 학습 데이터의 양도 늘고, 등장하는 로봇과 장면, 물체, task의 종류도 함께 늘어난다. 이 중 데이터 수를 늘린 효과와 다양성을 높인 효과를 따로 분리하려면 시연 수를 맞춘 비교가 더 필요하다.

###### 5.5.2 DINOv2와 SigLIP을 함께 사용하는 이유는 실험적으로 확인됐을까?

2절에서는 서로 다른 방식으로 학습한 두 vision encoder의 representation을 결합하면 서로 보완할 수 있다고 설명하였다. 이번에는 Table 9의 두 번째와 세 번째 행을 비교해 보자.

두 모델 모두 BridgeData V2만 학습하였다. 이때 SigLIP만 사용한 경우 40.6%, 여기에 DINOv2를 추가한 경우 45.6%로 평균 5.0%p 차이가 났다. Task별로는 당근을 접시에 올리는 경우 10점 중 1점에서 4점으로 올랐지만, 가지를 들어 올리는 경우 6.5점에서 5.5점으로 낮아졌다.

따라서 **BridgeData V2만 학습한 조건에서 dual encoder의 평균 점수가 더 높았다**고 정리할 수 있다. 

다만 **DINOv2와 SigLIP을 함께 사용했을 때 성능이 향상되었다는 사실만으로, 두 encoder가 서로 부족한 정보를 보완하였기 때문에 성능이 향상되었다고 결론 내릴 수 있을까?** 이를 확인하기 위해서는 각각의 vision encoder가 어떤 정보를 표현하고 있으며, 두 representation을 결합하였을 때 이러한 정보가 실제 action 예측에 어떻게 활용되는지도 살펴보아야 한다.

그러면 처음부터 왜 Prismatic VLM을 선택하였을까? 원 논문 3.4절에서 저자들은 BridgeData V2로 사전 실험을 진행하였다. 물체가 하나일 때에는 IDEFICS-1과 LLaVA의 성능이 비슷했지만, 여러 물체 중 지시한 물체를 조작하는 5개 task에서는 LLaVA가 평균 35%p 높았다. 

Prismatic VLM을 사용했을 때는 단일 물체와 다중 물체 조건에서 모두 LLaVA보다 약 10%p 높은 성능을 얻었다.

이때는 VLM backbone 전체를 바꾸었다. 따라서 Prismatic을 선택한 근거는 이 사전 실험에서, DINOv2 추가에 따른 차이는 Table 9에서 각각 확인하는 것이 적절하다.

###### 5.5.3 Vision encoder를 함께 FT하면 무엇이 달라지는가?

여기서 한 가지 더 구분해야 할 것이 있다. **어떤 vision encoder를 사용할 것인가**와 **선택한 vision encoder의 가중치를 로봇 행동 데이터로 업데이트할 것인가**는 서로 다른 질문이다.

3.3.2절에서 본 Table 10은 두 번째 질문을 다룬다. 저자들은 SigLIP ViT-SO 224px 기반 모델과 LLaVA v1.5 7B reproduction 모델을 각각 BridgeData V2로 학습하면서 vision encoder를 고정한 경우와 함께 FT한 경우를 비교하였다.

두 조건을 모두 평가한 항목에 한해 합산하면, vision encoder를 고정했을 때는 60회 중 28회 성공하여 46.7%, 함께 FT했을 때는 60회 중 48회 성공하여 80.0%였다. 일부 frozen 모델은 동작이 불안정하여 평가를 중단했으므로 이 항목은 0점으로 계산하지 않았다.

5.3절의 Frozen vision과 Full FT에서도 비슷한 경향이 나타났다. Table 10은 VLM이 로봇 행동을 처음 학습하는 단계이고, Table 1은 이미 로봇 행동을 학습한 VLA가 새로운 환경에 적응하는 단계라는 차이가 있다.

그렇다면 3.3.2절에서 이야기했던 것처럼, FT를 통해 컵의 위치를 더 정밀하게 표현할 수 있게 되었다고 결론 내릴 수 있을까?

여기서 측정한 값은 **로봇의 task success rate**이다. 같은 이미지를 입력했을 때 FT 전후의 어느 layer에서 컵의 위치를 얼마나 정확히 추정할 수 있는지는 측정하지 않았다. 저자들이 제시한 세밀한 위치 정보에 대한 설명과, 앞서 생각해 본 action token 예측에 유리한 representation이 학습되었을 가능성은 이 결과를 설명할 수 있는 가설로 남는다.

###### 5.5.4 시연의 첫 번째 action을 제거한 이유는 무엇일까?

부록 C에는 3.1절의 데이터 전처리가 4.4절의 closed-loop control에 어떤 영향을 미칠 수 있는지 보여 주는 사례가 나온다.

BridgeData V2의 원본 시연에는 **첫 시점마다 모든 성분이 0인 action이 기록**되어 있었다. **로봇이 움직이기 직전의 image가 주어질 때마다 아무것도 하지 않는 행동이 정답으로 주어진 셈**이다.

이 관계를 학습한 로봇이 inference 시 첫 번째로 움직이지 않는 행동을 예측했다고 하자. 로봇이 움직이지 않았으므로 다음에 촬영한 image도 이전과 거의 같을 것이다. 그러면 모델은 다시 같은 행동을 예측할 수 있다. 저자들은 실제로 로봇이 이처럼 멈춰 있는 현상을 자주 관찰하였고, **각 시연의 첫 번째 transition을 제거하여 학습하자 대부분의 경우 이 현상이 완화**되었다고 보고하였다.

그러면 비공개 모델인 RT-2-X도 같은 방식으로 데이터를 전처리하여 다시 학습시킬 수 있었을까?

1절에서 지적한 접근성 문제가 여기서 실제로 나타난다. 저자들은 RT-2-X를 다시 학습시킬 수 없어, BridgeData V2 평가에서는 항상 두 번째로 가능성이 높은 action을 요청하였다. 첫 번째 action이 모두 0일 때만 다시 요청하는 방법도 시도했으나 성능이 더 낮았다. 저자들은 재요청에 따른 지연이 로봇의 움직임을 방해했을 가능성을 제시하였다.

따라서 5.1절의 WidowX 성능 차이를 해석할 때는 두 모델의 학습 데이터와 구조 외에도 **어떤 데이터를 제거하고 학습했는지, 추론 시 어떤 방법으로 action을 요청했는지**까지 고려해야 한다. 부록 C에는 이 전처리만으로 성공률이 몇 %p 향상되었는지에 대한 별도의 수치는 제시되지 않았다.

###### 5.5.5 나머지 설계 선택들은 어디까지 검증되었을까?

3.1절에서 다룬 DROID의 경우 학습 중 action token prediction accuracy가 계속 낮았다. 저자들은 DROID의 다양성을 충분히 학습하려면 더 높은 혼합 비중이나 더 큰 모델이 필요할 수 있다고 보았다. 저자들은 최종 모델의 성능을 고려해 처음에 10%로 포함했던 DROID를 마지막 1/3의 학습에서 제외하고 그 비중을 나머지 데이터셋에 재분배하였다. 부록 A의 Table 3은 DROID를 제외하기 전의 혼합 비율을 보여 준다. DROID를 끝까지 유지한 경우와 비교한 최종 로봇 성공률은 보고되지 않았다.

3.3.3절의 해상도와 learning rate는 직접 조건을 바꿔 보았다. **입력을 224 × 224에서 384 × 384로 높여도 관찰된 성능 차이가 없고 학습 시간이 약 3배로 늘어났으며, 비교한 learning rate 중에서는 2 × 10⁻⁵로 고정한 경우가 가장 좋았다. Warmup을 적용한 추가적인 이점도 관찰되지 않았다.** 한편 학습 중 action token accuracy가 95%를 넘어설 때까지 로봇 성능이 계속 향상되었다는 결과는 학습 과정에서 관찰한 경향이다.

마지막으로 2절의 action token 표현과 4.2절의 생성 방법을 생각해 보자. 이 논문에서는 256개 token ID를 재사용하는 방법과 vocabulary를 확장하는 방법, 또는 같은 시점의 7개 성분을 순차적으로 생성하는 방법과 병렬로 생성하는 방법을 각각 비교하지는 않았다. 5.2절에서 Diffusion Policy의 입력과 출력을 함께 바꾼 결과만으로도, 7개 성분을 병렬로 생성했을 때 어떤 차이가 날지는 알 수 없다.

그러면 5.5절을 시작하면서 제기했던 질문으로 돌아가 보자. OpenVLA의 어떤 설계가 성능 향상에 기여했을까?

| 설계 선택 | 실험에서 확인한 내용 | 이 결과만으로 알 수 없는 부분 |
| --- | --- | --- |
| OpenX mixture 사용 | WidowX의 8개 task에서 BridgeData V2만 학습한 경우 45.6%, OpenX로 학습한 경우 76.3% | 시연 수와 데이터의 다양성이 각각 얼마나 기여했는가? |
| DINOv2와 SigLIP을 함께 사용 | BridgeData V2만 학습한 조건에서 SigLIP 단독 대비 평균 5.0%p 향상 | 두 encoder가 서로 어떤 정보를 보완하였는가? |
| Vision encoder FT | Table 10에서 두 조건을 모두 평가한 항목의 성공률이 46.7%에서 80.0%로 향상 | 물체의 위치를 더 정밀하게 표현하게 되었는가? |
| 시연의 첫 번째 action 제거 | BridgeData V2에서 로봇이 움직이지 않는 현상이 완화됨 | 이 전처리만으로 성공률이 몇 %p 향상되었는가? |
| Autoregressive decoding | 7개 action token을 순차적으로 생성하여 실제 로봇을 제어함 | 같은 시점의 7개 성분을 병렬로 생성하면 어떤 차이가 발생하는가? |
| 학습 후반에 DROID 제외 | DROID의 action token prediction accuracy가 계속 낮아 마지막 1/3의 학습에서 제외함 | DROID를 끝까지 포함했을 때와 비교하면 성공률이 얼마나 달라지는가? |

여기서 한 가지 주의해야 할 점이 있다. 5.1.2절에서 WidowX의 17개 task에 대해 OpenVLA와 RT-2-X의 성공률 차이가 20.0%p라고 하였다. 그러면 이 중 5.0%p는 DINOv2를 추가했기 때문이라고 볼 수 있을까?

Table 9의 5.0%p는 **BridgeData V2만 학습한 두 모델을 WidowX의 8개 task에서 비교**하여 얻은 값이다. 비교한 모델과 학습 데이터, 평가한 task가 다르므로, 이 값을 이용해 RT-2-X와의 성능 차이 중 얼마가 DINOv2를 추가한 데서 비롯되었는지 구할 수는 없다.

정리하면, OpenVLA는 공개된 하나의 policy를 두 종류의 로봇에서 추가 FT 없이 사용할 수 있었고, 목표 환경의 시연을 확보한 경우 새로운 task에 맞춰 학습할 수 있었다. 특히 여러 물체 중 지시에 맞는 대상을 골라야 하는 상황에서 사전학습의 이점이 두드러졌다. 반면 정교한 동작이 필요한 일부 task에서는 다른 policy가 더 좋은 성능을 보였고, 같은 모델을 사용하더라도 추론 속도와 제어 방식에 따라 실제 수행 결과가 달라졌다.

### 6. Limitations

4.4절에서 컵을 집기 위해 그리퍼를 움직일 때마다 달라진 장면을 다시 촬영하고, 이를 이용해 다음 action을 예측한다고 하였다. 그런데 저자들은 OpenVLA가 한 장의 image만을 입력으로 받는다는 점을 한계로 지적하였다.

먼저 원 논문의 6절 Discussion and Limitations에서 저자들이 직접 언급한 한계를 살펴보자. 이후에는 5절에서 살펴본 실험의 조건과 평가 방법을 바탕으로, 그 결과를 어디까지 해석할 수 있을지 생각해 보자.

##### 6.1 원 논문에서 저자들이 언급한 한계

###### 6.1.1 컵을 집을 때까지 여러 장의 image를 보는데, 왜 한 장만 입력으로 받는다고 할까?

그리퍼가 컵에 가까워지는 경우와, 컵을 놓친 뒤 다시 멀어지는 경우를 생각해 보자. 두 경우 모두 그리퍼가 같은 위치를 지나는 순간에 image를 촬영하면, 그리퍼와 컵의 위치 관계가 거의 동일하게 나타날 수 있다. 이때 직전에 촬영한 image도 함께 볼 수 있다면 그리퍼가 어느 방향으로 움직이고 있었는지 알기 쉬울 것이다.

그런데 4.4절에서 다음 action을 예측할 때 OpenVLA에 입력한 것은 새로 촬영한 image 한 장과 instruction이다. 직전에 사용한 image까지 함께 입력하지는 않았다. 즉, **하나의 task를 수행하는 동안에는 여러 번 관찰하지만, 한 번의 action을 예측할 때 사용하는 image는 한 장이다.**

5.2.1절에서 살펴본 기본 Diffusion Policy의 경우에는 두 시점의 image와 로봇 자신의 상태 정보도 함께 입력받았다. **저자들은 향후 OpenVLA에서도 여러 장의 image, 관절 각도와 같은 로봇 자신의 상태 정보(proprioception), 이전 시점의 관찰 결과(observation history)를 함께 활용할 수 있도록 하는 방안을 제시**하였다.

###### 6.1.2 추론에 필요한 GPU 메모리를 줄이면 빠른 제어가 필요한 로봇에서도 사용할 수 있을까?

5.4절에서 4-bit로 양자화하였을 때 추론에 필요한 GPU 메모리가 7.0 GB까지 줄어드는 것을 확인하였다. 그러면 GPU 메모리가 충분하다면, 로봇이 요구하는 속도에 맞추어 action을 전달할 수 있을까?

원 논문 3.5절에서 저자들은 별도의 추론 가속 기법을 적용하지 않고 RTX 4090 한 장에서 OpenVLA를 실행하였을 때, 약 6 Hz로 동작한다고 하였다. 여기서 6 Hz는 1초에 6개의 action token을 생성한다는 뜻일까?

4.2절에서 살펴본 것처럼 7개의 action token을 모두 생성해야 한 시점에 수행할 하나의 action을 얻을 수 있다. 6 Hz는 이러한 action을 1초에 약 6개 예측한다는 뜻이다. 하나의 action을 얻는 데 평균 약 0.17초가 걸린다. 반면 저자들이 예로 든 ALOHA는 50 Hz로 동작하므로 0.02초마다 새로운 제어 명령이 필요하다.

이처럼 **모델을 GPU 메모리에 올릴 수 있더라도, 매번 한 시점의 action만 예측하는 현재 방식으로는 다음 명령이 필요한 시점까지 예측을 마치지 못할 수 있다.**

5.2.1절에서 Diffusion Policy는 한 번에 여러 시점의 action을 예측한다고 하였다. 이처럼 **action chunking을 적용하면 매번 모델의 추론이 끝날 때까지 기다리지 않고, 미리 예측한 action을 차례로 전달할 수 있다. 저자들은 보다 정교한 양팔 조작 task까지 다루기 위해 action chunking을 적용하거나, speculative decoding 등을 이용해 token 생성 속도를 높이는 방안을 제시**하였다.

여기서 **speculative decoding**은 작은 모델이 먼저 제안한 여러 개의 token을 큰 모델이 한 번의 forward pass에서 병렬로 검증하는 방법이다. 4.2절의 greedy decoding을 예로 들어 보자. 작은 모델이 제안한 3개의 action token 중 앞의 2개만 OpenVLA의 예측과 일치한다면, 앞의 2개는 그대로 사용하고 세 번째는 OpenVLA가 예측한 token으로 바꾼다. 이 경우 **OpenVLA의 한 번의 forward pass로 3개의 action token을 확정할 수 있다.** 앞서 언급한 6 Hz는 이 방법을 적용하지 않고 측정한 값이다.

###### 6.1.3 기존 policy보다 성공률이 높으면, 같은 task를 반복해서 맡겨도 될까?

5.1.2절에서 WidowX의 17개 task에 대한 평균 성공률은 RT-2-X가 50.6%, OpenVLA가 70.6%였다. 두 모델을 비교하면 OpenVLA가 20.0%p 앞선다. 그런데 내가 로봇에게 반복해서 시키고 싶은 일이 흰색 테이프를 집어 드는 것이라면 어떨까?

부록 B.1의 Table 4를 다시 보면, 흰색 테이프를 집어 드는 task에서 RT-2-X는 10점 만점에 0점, OpenVLA는 1점을 얻었다. 이 경우에도 OpenVLA의 점수가 더 높기는 하다.

저자들은 평가한 task에서 OpenVLA의 성공률이 대체로 90%에 미치지 못한다는 점을 지적하였다. **다른 policy보다 좋은 성능을 얻었는가와, 주어진 task를 반복해서 수행할 때 얼마나 안정적으로 성공하는가는 서로 다른 질문이다.**

###### 6.1.4 어떤 VLM을 기반으로 VLA를 학습하는 것이 가장 좋을까?

5.1.2절에서 비교한 OpenVLA는 7B이고, RT-2-X는 55B이다. 그렇다면 VLA를 학습할 때에는 오히려 크기가 작은 VLM을 사용하는 편이 더 좋은 것일까?

두 모델은 기반 VLM의 크기와 함께 로봇 학습 데이터의 구성, vision encoder, 학습 방법 등도 다르다. 따라서 두 모델의 성공률만 비교해서는 기반 VLM의 크기가 성능에 어떤 영향을 주었는지 알 수 없다.

저자들은 계산 자원의 제약으로 인해 **기반 VLM의 크기를 바꾸면 VLA의 성능이 어떻게 달라지는지, 로봇 행동 데이터와 인터넷 규모의 image-text 데이터를 함께 학습하면 얼마나 도움이 되는지, 어떤 visual feature가 로봇 행동 예측에 가장 적합한지** 등을 충분히 실험하지 못하였다고 밝혔다.

##### 6.2 Experiments의 결과를 해석할 때 고려해야 할 한계

여기서부터는 5절에서 직접 점수를 합산하고, 서로 다른 실험의 결과를 비교하면서 내가 추가로 궁금했던 점들을 정리하였다.

###### 6.2.1 230회 평가에서 171점을 얻었다면, 171번 task를 완수한 것일까?

5.1.2절에서 OpenVLA는 WidowX에서 120점, Google Robot에서 51점을 얻었다. 이를 합산하여 구한 평균 성공률은 약 74.3%였다.

그런데 5.1.1절에서 파란색 컵과 분홍색 컵 중 지시한 컵을 접시 위에 올리는 task를 다시 보자. OpenVLA는 10회 평가에서 9.5점을 얻었다. 그러면 컵을 접시 위에 올리는 데 성공한 횟수는 몇 회일까?

지시한 컵을 접시 위에 올리면 1점, 올바른 컵을 향해 움직였지만 task를 완수하지 못하면 0.5점이다. 10회 중 9회는 task를 완수하고, 나머지 1회는 올바른 컵을 향해 움직였을 때 9.5점이 된다. 이때 배점을 기준으로 계산하면 95%이고, task를 끝까지 수행한 횟수를 기준으로 계산하면 90%이다.

그러면 10회 평가에서 8점을 얻었다고 가정해 보자. 8회 완수하고 2회 실패해도 8점이고, 6회 완수하고 나머지 4회에 각각 0.5점씩 받아도 8점이다. 같은 8점이지만 task를 완수한 횟수는 달라진다.

따라서 **74.3%는 두 로봇에서 얻을 수 있는 총점 중 OpenVLA가 얻은 점수의 비율이지, 완수한 task의 개수가 아니다.** 일부 task에는 부분 점수가 포함되어 있으므로, 171점이라는 값만 가지고 230회 중 정확히 몇 회 task를 완수하였는지는 알 수 없다.

###### 6.2.2 추가 FT 없이 동작했다면, 처음 보는 로봇에서도 동작할까?

WidowX와 Google Robot에서 OpenVLA를 평가할 때에는 평가할 task에 맞춰 추가 FT를 진행하지 않았다. 그런데 두 로봇으로 수집한 시연을 OpenVLA가 처음 접한 시점은 언제일까?

3.1절에서 살펴본 OpenX mixture에는 이미 WidowX로 수집한 BridgeData V2와 Google Robot으로 수집한 Fractal이 포함되어 있었다. Google Robot의 OOD 평가에서 새로운 물체와 지시가 주어지더라도, 이를 수행하는 로봇은 여전히 Google Robot이다.

즉, 5.1절에서 확인한 것은 **장면이나 지시 등이 달라졌을 때 학습 과정에서 접한 로봇으로 추가 FT 없이 task를 얼마나 잘 수행하는가**이다. 학습 시 특정 로봇으로 수집한 시연을 모두 제외하고, 이후 해당 로봇에 바로 연결하였을 때의 성능은 이 실험으로 알 수 없다.

###### 6.2.3 OpenX로 미리 학습하면 시연을 몇 개나 덜 수집해도 될까?

5.2.2절에서 세 물체 중 지시한 물체를 접시 위에 올리는 task에 동일한 150개의 시연을 사용했을 때, OpenVLA (scratch)는 16.7%, OpenVLA를 FT한 경우에는 69.4%를 기록하였다.

그러면 OpenX로 미리 학습한 OpenVLA에는 시연을 50개만 주어도, 150개를 사용한 OpenVLA (scratch)만큼의 성능을 얻을 수 있을까?

5.2절에는 실제로 시연을 50개 사용한 실험도 있다. 그런데 당근을 그릇에 넣는 task에서 시연을 50개 사용한 결과를 가지고, 세 물체 중 하나를 골라 접시 위에 올리는 task에 필요한 시연 수를 추정할 수 있을까?

이를 확인하려면 **동일한 task에서 시연 수를 바꾸어 가며 두 모델을 각각 학습한 뒤, 같은 성공률에 도달하는 데 필요한 시연 수를 비교**해야 한다. 원 논문의 실험으로는 주어진 150개의 시연을 어느 방법이 더 잘 활용하였는지는 알 수 있지만, 사전학습을 통해 시연을 몇 개나 덜 수집할 수 있었는지까지는 알 수 없다.

###### 6.2.4 평균 성공률이 같으면, 같은 task를 비슷하게 수행한 것일까?

5.3.2절에서 LoRA의 rank를 32에서 64로 늘려도 평균 성공률은 68.2%로 같았다. 그러면 두 모델이 성공한 task도 비슷하였을까? 원 논문의 Table 1에 제시된 평균을 부록 B.3의 Table 8에서 조건별로 나누어 보자.

| Task | 평가 횟수 | Rank 32 | Rank 64 |
| --- | --- | --- | --- |
| 당근을 그릇에 넣기 (ID) | 10회 | 60.0% | 90.0% |
| 당근 대신 가지를 그릇에 넣기 (OOD) | 5회 | 60.0% | 40.0% |
| 지시한 물체를 접시 위에 올리기 (ID) | 12회 | 75.0% | 62.5% |
| 처음 보는 물체 중 지시한 물체를 접시 위에 올리기 (OOD) | 6회 | 75.0% | 66.7% |
| 전체 | 33회 | 68.2% | 68.2% |

당근을 그릇에 넣는 ID 조건에서는 rank 32가 10회 중 6회, rank 64가 9회 성공하였다. 반면 지시한 물체를 접시 위에 올리는 ID 조건에서는 rank 32가 12점 중 9점, rank 64가 7.5점을 얻었다.

각 조건에서 얻은 점수를 합산하면 두 경우 모두 33점 만점에 22.5점이다. **전체 점수는 같지만, 어떤 task에서 점수를 얻었는지는 달랐다.**

그렇다고 당근을 그릇에 넣을 때는 항상 rank 64를 사용하는 것이 좋다고 할 수 있을까? 당근을 가지로 바꾼 OOD 조건에서는 오히려 rank 32의 성공률이 20%p 더 높았다. 그런데 이 20%p는 5회 중 3회 성공한 경우와 2회 성공한 경우의 차이이다. 조건별로 평가한 횟수가 적으므로, 반복해서 평가하였을 때에도 같은 차이가 나타나는지는 추가로 확인할 필요가 있다.

###### 6.2.5 그러면 LoRA로 FT한 OpenVLA를 4-bit로 양자화해서 사용하면 될까?

1.2절에서 제기한 문제로 돌아가 보자. 내가 사용할 수 있는 GPU가 한 장뿐이라면, 5.3절과 5.4절의 결과를 함께 활용하고 싶을 것이다. LoRA로 학습에 필요한 GPU 메모리를 줄이고, 학습한 모델을 4-bit로 양자화하여 추론에 필요한 GPU 메모리도 줄이는 것이다.

그런데 5.3절에서 LoRA로 FT한 모델을 그대로 가져와 5.4절에서 양자화한 것일까?

원 논문의 Table 1에서는 Franka-Tabletop의 두 task를 이용해 FT 방법을 비교하였다. Table 2에서는 WidowX의 8개 task를 이용해 추론 시 가중치의 정밀도를 바꾸어 보았다. 또한 원 논문 각주 4에서 밝혔듯이, 두 실험에는 SigLIP만을 vision encoder로 사용하고 더 작은 OpenX mixture로 학습한 OpenVLA 변형 모델을 사용하였다.

따라서 두 표만으로는 **DINOv2와 SigLIP을 함께 사용하는 최종 OpenVLA를 새로운 task에 맞게 LoRA로 FT하고, 이를 다시 4-bit로 양자화했을 때에도 성능이 유지되는지 알 수 없다.**

예를 들어, 최종 OpenVLA를 당근을 그릇에 넣는 task에 맞추어 LoRA로 FT하였다고 하자. 이때 얻은 동일한 checkpoint를 같은 GPU에서 bfloat16과 4-bit로 각각 실행하고, 동일한 초기 조건에서 task 성공률을 비교하면 양자화 이후에도 성능이 유지되는지 확인할 수 있다. 5.4.2절에서 살펴보았듯이, 이때에는 다음 action을 전달하기까지 걸린 시간도 함께 측정할 필요가 있다.

### 7. Questions

##### 7.1 꼭 Autoregressive next-token generation 을 사용해야 하는가?

OpenVLA는 standard next-token prediction objective로 학습된다. 3.2.2절에서 살펴보았듯이, 학습 시에는 teacher forcing을 적용하고, inference 시에는 앞서 예측한 action token을 이용해 다음 action token을 autoregressive하게 생성한다.

언어는 어순이라는 특성이 있으니까 autoregressive 방식으로 다음 단어를 예측하는 것이 자연스럽다. 그런데 7D robot action은 동일한 시점에 수행되는 하나의 행동을 구성하는 값들인데, 굳이 autoregressive한 방식으로 예측해야 하는가?

예를 들어, 로봇의 end-effector가 컵을 향해 대각선으로 이동해야 한다고 하자. 이때 x축 방향으로 먼저 이동한 뒤 y축 방향으로 이동해야 하는 것은 아니다. 그렇다고 두 이동량이 서로 독립적인 값인 것도 아니다. 컵이 어디에 있느냐에 따라 x축과 y축 방향으로 각각 얼마나 이동해야 하는지가 함께 달라진다.

즉, **동일한 시점의 action을 구성하는 7개 성분 사이에 시간적인 선후 관계가 정해져 있지 않다는 것과, 각 성분의 값이 서로 독립적이라는 것은 별개의 이야기이다.**

그러면, 꼭 autoregressive manner 로 7개 action token 들을 예측하지 않아도 되지 않나? 적어도 $\Delta x$ 안의 x, y, z 이동값들은 병렬로 한 번에 생성하거나, robot action 을 예측하는 시점을 묶어서 처리하는 편이 더 좋지 않을까?

여기서 두 가지를 구분해 보자. 앞에서 이야기한 것처럼 한 시점의 x, y, z 이동량을 한 번에 예측하는 것은 **같은 시점의 여러 성분을 병렬로 생성하는 방법(parallel decoding)이다**. 반면, 컵을 향해 이동하는 동안 앞으로 여러 시점에 걸쳐 수행할 action을 한 번에 예측하는 것을 **action chunking**이라고 한다. 두 방법을 함께 적용할 수도 있다.

그러면 이러한 성분 간의 관계를 반영하기 위해, inference 시 반드시 앞서 예측한 성분의 값을 다음 성분을 예측할 때 입력으로 사용해야 할까? 5.5.5절에서 살펴보았듯이, 원 논문에서는 동일한 시점의 7개 action token을 순차적으로 생성하는 경우와 병렬로 생성하는 경우를 같은 조건에서 비교하지 않았다. 따라서 **원 논문의 실험 결과만으로는 autoregressive next-token generation이 꼭 필요한지 알 수 없다.**

-> 후속 연구인 [OpenVLA-OFT](https://arxiv.org/html/2502.19645v2#S5.T1)에서는 실제로 앞서 이야기한 두 가지 방법을 모두 적용해 보았다. 먼저 한 시점의 7개 action token이 들어갈 자리에 위치 정보만 서로 다른 7개의 빈 embedding을 넣어 준다. 이때 bidirectional attention을 적용하여 각 위치에서 다른 위치의 중간 feature를 참조할 수 있도록 한다. 앞의 컵 예시로 돌아가 보면, **x축 방향의 이동량을 먼저 확정하지 않고도 x축과 y축 방향의 이동량을 함께 예측할 수 있는 것이다.**

그러면 7개 성분을 한 번에 예측했을 때는 얼마나 빨라졌을까? Table II를 보면, NVIDIA A100에서 한 시점의 action을 생성하는 데 걸린 시간은 기존 OpenVLA에서 평균 239.6 ms, parallel decoding만 적용했을 때 62.9 ms였다. 7번에 걸쳐 수행하던 decoder의 forward pass를 한 번으로 줄인 것이다.

여기에 action chunking을 적용하면 어떻게 될까? 8개 시점의 action을 예측하고 싶다면, 한 시점당 7개씩 총 56개의 자리를 마련해 두고 한 번의 forward pass에서 56개 action token을 모두 예측하면 된다.

그러면 task success rate도 높아졌을까? Table I을 보면, 기존과 같이 discrete action token을 사용하면서 두 방법을 함께 적용했을 때 LIBERO의 네 가지 task suite에 대한 평균 성공률은 76.5%에서 90.2%로 높아졌다. 그런데 Table II를 다시 보면, parallel decoding만 적용한 경우의 성공률은 따로 보고하지 않았다. 즉, **7개 성분을 꼭 순차적으로 생성할 필요는 없다.** 다만 13.7%p 중 얼마가 parallel decoding만의 효과인지는 알 수 없다. 

##### 7.2 Vision encoder 를 FT하면 물체의 위치를 더 정밀하게 표현할 수 있는가?

5.5.3절에서 vision encoder를 함께 FT하였을 때 로봇의 task success rate가 높아지는 것을 확인하였다. 그런데 3.3.2절의 예시로 돌아가 보자. 로봇이 이전보다 컵을 더 잘 집게 되었다는 사실만으로, image 상에서 컵의 위치를 더 정확하게 파악하게 되었다고 볼 수 있을까?

Vision encoder를 FT하면 실제로 fine-grained spatial information을 더 잘 표현하게 되는가? 그렇다면 vision encoder의 어느 layer에서, 어떤 형태의 spatial representation이 변화하는가?

Table 10에서 측정한 값은 **로봇이 주어진 task를 얼마나 잘 수행하였는가**이다. FT 전후에 동일한 image를 입력했을 때, vision encoder의 각 layer에서 얻은 representation으로부터 컵의 위치를 얼마나 정확하게 추정할 수 있는지는 측정하지 않았다. 따라서 이 결과만으로는 물체의 위치를 더 정밀하게 표현하게 되었는지, 어느 layer에서 이러한 변화가 발생하였는지 알 수 없다.

그러면 컵의 위치만 조금씩 바꾸어 가며 촬영한 image들을 FT 전후의 vision encoder에 각각 입력해 보면 어떨까? FT 전후의 모델 모두 vision encoder의 가중치를 고정한 채, 각 layer의 출력으로부터 컵의 중심 좌표를 예측하는 linear layer만 따로 학습시킨다. 이후 학습에 사용하지 않은 동일한 image들에 대해 좌표 예측 오차를 비교하면, **어느 layer에서 컵의 위치 정보를 더 정확하게 읽어 낼 수 있게 되었는지** 살펴볼 수 있을 것이다. 이때 위치 예측 오차가 줄었다면, 실제로 OpenVLA가 컵을 집을 때에도 그 정보를 활용하고 있는지는 다시 확인해 보아야 한다.

-> 후속 연구인 [ReVLA](https://arxiv.org/html/2409.15250v3#S3.F2)의 Fig. 2를 보면, 앞서 생각해 본 것과 유사한 실험이 있다. 저자들은 사전 학습된 DINOv2와 OpenVLA의 vision encoder로 사용된 DINOv2에서 각각 feature를 추출한 뒤, linear probe를 이용해 각 pixel의 깊이를 예측하였다. 흥미롭게도 OpenVLA의 DINOv2를 사용했을 때 오히려 depth map에서 물체의 세부적인 형태가 잘 드러나지 않았다.

그러면 action을 예측하도록 학습할 때, 장면의 깊이에 대한 정보도 함께 알려 주면 어떨까? [Spatial Forcing](https://arxiv.org/html/2510.12276v2#S2.F3)에서는 OpenVLA-OFT의 중간 layer에 있는 visual token이 3D vision model인 VGGT가 추출한 feature와 유사해지도록 loss를 추가하였다. Fig. 3을 보면, 이렇게 학습한 모델의 visual token으로부터 예측한 depth map에서 물체의 윤곽이 더 뚜렷하게 나타났다.

앞의 예시로 돌아가서, 카메라 앞에 놓인 컵을 앞뒤로 움직이지 않고 오른쪽으로만 조금 옮겼다고 하자. 그러면 깊이는 그대로이지만 image 상에서 컵의 중심 좌표는 달라진다. **Vision encoder를 FT했을 때 컵의 중심 좌표를 더 정확하게 읽어 낼 수 있게 되었는지, 로봇이 컵을 집을 때 그 정보를 활용하는지**는 두 실험에서 확인한 깊이 예측 결과만으로는 알 수 없다.

##### 7.3 OpenVLA의 out-of-the-box 성능은 어디에서 비롯되는가?

OpenVLA가 WidowX와 Google Robot에서 높은 out-of-the-box 성능을 보인 데에는 **해당 로봇의 시연을 자주 접한 것과, 다른 로봇의 시연을 함께 학습한 것이 각각 얼마나 기여했을까?**

5.1.1절에서 살펴본 것처럼, OpenVLA는 평가에 사용한 두 종류의 로봇으로 수집한 demonstration을 학습 과정에서 이미 접했다. 원 논문의 Table 3에 제시된 DROID 제외 전의 비율을 보면, BridgeData V2와 Fractal의 혼합 비중은 각각 13.3%, 12.7%이다.

그러면 WidowX에서의 성능만을 높이고 싶다면, 아예 BridgeData V2의 비중을 100%로 두고 학습시키는 편이 더 좋지 않을까?

5.5.1절에서 살펴본 Table 9에서 이 질문에 대한 단서를 얻을 수 있다. 동일한 Prismatic VLM에서 출발한 두 모델을 WidowX의 8개 task에서 비교하였다. BridgeData V2만 학습한 OpenVLA-Bridge의 평균 성공률은 45.6%, 여러 로봇의 시연을 함께 학습한 OpenVLA의 평균 성공률은 76.3%였다.

그런데 같은 표에서 두 가지 task를 비교해 보자. ‘가지를 냄비에 넣어라’라는 task의 기본 난도에서 OpenVLA-Bridge는 10점 중 2점, OpenVLA는 10점을 얻었다. 반면, 가지와 빨간 병을 함께 두고 둘 중 지시한 물체를 냄비에 넣도록 했을 때에는 각각 8점과 7.5점을 얻었다.

**OpenX로 학습했을 때 평균 성공률은 높아졌지만 그 차이는 task마다 달랐다.** 그런데 OpenX로 학습하면서 로봇의 종류와 함께 시연 수, 장면, 물체, task의 다양성도 달라졌다. 이 중 무엇이 가지를 냄비에 넣는 데 도움이 되었을까?

여기서 한 가지 더 생각해 보자. BridgeData V2만 학습한 모델이 OpenX를 학습한 모델보다 학습 과정에서 실제로 WidowX의 시연을 더 많이 보았다고 할 수 있을까?

공식 구현의 데이터 로더에서는 dataset별 가중치에 각 dataset의 transition 수를 곱한 뒤, 합이 1이 되도록 정규화하여 sampling 비율을 구한다. 따라서 **학습 데이터에서 차지하는 비중과 학습하는 동안 실제로 뽑힌 sample 수**를 구분해야 한다. 실제 노출 횟수를 비교하려면 전체 학습량과 3.1절에서 설명한 학습 후반의 혼합 비율 변화도 알아야 한다.

그렇다면 전체 학습 step과 batch size를 고정하고, 두 모델에 동일한 WidowX 시연을 같은 횟수만큼 보여 주면 어떨까? 나머지 sample은 한 모델에는 다른 로봇 한 종류의 시연으로, 또 다른 모델에는 여러 종류의 로봇 시연으로 채운다. 이때 장면, 물체, task까지 최대한 맞춰 준다면, 함께 학습한 로봇의 종류를 늘렸을 때 WidowX의 성능이 어떻게 달라지는지 확인할 수 있을 것이다.

반대로 함께 학습할 로봇의 종류를 고정하고 BridgeData V2의 비중을 바꿔 보면, 같은 학습량에서 WidowX의 시연을 얼마나 자주 접하는지가 성능에 미치는 영향도 살펴볼 수 있다. Google Robot에 대해서도 Fractal의 비중을 바꿔 같은 질문을 해 볼 수 있다.

WidowX의 시연을 자주 접한 효과와 다른 로봇의 시연을 함께 학습한 효과는 동시에 나타날 수 있다. Table 9만으로는 두 효과가 각각 얼마나 기여했는지 알기 어렵다. 여기서 한 가지 더 궁금하다. **다른 로봇의 시연을 통해 학습한 representation 중, OpenVLA가 WidowX로 가지를 집어 냄비에 넣을 때에도 활용하는 정보는 무엇일까?**

-> OpenVLA에 앞서 발표된 [Open X-Embodiment](https://arxiv.org/html/2310.08864v9#S5.T2)에서는 반대로 WidowX의 시연을 함께 학습한 것이 Google Robot에도 도움이 되었는지 살펴보았다. 이를 어떻게 확인하였을까? Google Robot의 학습 데이터에는 없지만 WidowX의 Bridge 데이터에는 등장하는 물체와 동작을 골라, Google Robot으로 해당 task를 수행하도록 하였다.

Table II의 (2), (3)행을 보면, RT-2-X(55B)의 해당 task 성공률은 Bridge 데이터를 제외하고 학습했을 때 42.8%, 포함하여 학습했을 때 75.8%였다. **WidowX로 수집한 시연을 함께 학습했을 때, Google Robot으로 해당 task를 더 잘 수행할 수 있었던 것이다.**

그러면 다른 로봇의 시연을 같은 수만큼 보여 준다면, 어떤 시연을 선택하더라도 비슷한 결과를 얻을 수 있을까? [Data Analogies Enable Efficient Cross-Embodiment Transfer](https://arxiv.org/html/2603.06450v2#S4.F8)에서는 $\pi_{0.5}$를 FT할 때 한 epoch 동안 추가로 학습하는 sample 수를 고정하고, 그 구성을 바꾸어 보았다. 이때 mini-batch의 절반은 목표 로봇의 시연으로, 나머지 절반은 추가로 학습할 데이터로 구성하였다.

어떤 시연을 추가하였을까? 예를 들어, WidowX와 Franka가 같은 장면에서 같은 물체를 같은 곳으로 옮기는 시연을 각각 수집한다. 두 로봇의 동작 속도가 달라도 물체를 집는 시점끼리, 내려놓는 시점끼리 대응시켜 주는 식이다.

Fig. 8에서 비교한 두 경우를 살펴보자. 한쪽은 mini-batch의 나머지 절반을 OXE 데이터로만 채웠다. 다른 한쪽은 그중 60%를 OXE 데이터로, 40%를 앞서 짝지은 시연으로 채웠다. 이때 카메라 시점과 로봇의 형태를 고려하여 OXE의 sampling 비율도 조정하였다. 실제 로봇에서의 task 성공률은 후자가 더 높았다. 즉, **다른 로봇의 시연을 얼마나 많이 보여 주는지와 함께, 어떤 시연을 보여 주는지도 중요하다.**

다만 이 두 연구에서 사용한 모델은 각각 RT-2-X와 $\pi_{0.5}$이다. OpenVLA가 가지를 냄비에 넣을 때 다른 로봇의 시연에서 어떤 정보를 가져다 썼는지, 그 효과가 WidowX의 시연을 자주 접한 효과에 비해 얼마나 컸는지는 여전히 open question 이다.

##### 7.4 새로운 task에 대해 FT하면 기존에 학습한 행동을 잊어버리지는 않을까?

5.1.1절에서 파란색 컵과 분홍색 컵을 함께 두고, WidowX에게 지시한 컵을 접시 위에 올리도록 하였다. 이때 OpenVLA는 10점 만점에 9.5점을 얻었다.

이번에는 5.2.2절에서와 같이 Franka에게 세 물체 중 지시한 물체를 접시 위에 올리도록 학습시켰다고 하자. **이렇게 FT한 OpenVLA를 다시 WidowX에 연결하면, 여전히 파란색 컵과 분홍색 컵 중 지시한 컵을 집어 접시 위에 올릴 수 있을까?**

원 논문의 Table 7에서 비교한 OpenVLA와 OpenVLA (scratch)는 모두 FT 이후 Franka에서 평가하였다. 이를 통해 OpenX로 미리 학습한 것이 Franka의 새로운 task를 학습하는 데 얼마나 도움이 되었는지 확인할 수 있었다. 그런데 **OpenX에서 학습한 정보가 Franka의 새로운 task를 학습하는 데 도움이 되었다고 해서, FT 이후에도 기존의 행동을 잘 수행할 수 있다는 것까지 알 수 있을까?** 원 논문에는 Franka에 맞춰 FT한 모델을 다시 WidowX나 Google Robot에서 평가한 결과가 없다.

3.2.3절에서 살펴본 CE loss를 다시 생각해 보자. 공식 구현에서처럼 목표 task 하나로 학습 데이터를 구성하고 Franka의 시연만으로 FT를 진행하면, 모델이 Franka의 정답 action token에 높은 확률을 부여하도록 parameter를 업데이트한다. 이때 같은 parameter의 변화가 WidowX의 image와 instruction을 입력했을 때 예측하는 action에도 영향을 줄 수 있다. 이처럼 새로운 task를 학습하는 과정에서 기존에 잘 수행하던 task의 성능이 급격히 저하되는 현상을 **catastrophic forgetting**이라고 한다.

그러면 5.3절에서 살펴본 LoRA를 사용하면 어떨까? LoRA는 기존 가중치를 고정하지만, 추론 시에는 학습한 변화량도 함께 사용한다. 따라서 기존 가중치가 그대로 남아 있어도 같은 image와 instruction에 대해 예측하는 action은 달라질 수 있다. Table 1에서 Full-FT와 LoRA의 평균 성공률이 비슷했던 것도 Franka의 두 task에서 얻은 결과이다.

실제로 후속 연구인 RL’s Razor의 Fig. 2에서는 OpenVLA-7B에 캔을 집어 들어 올리는 동작을 학습시키고, 기존에 수행하던 서랍 여닫기 성능이 어떻게 달라지는지 평가하였다. 저자들은 SimplerEnv에서 supervised FT를 적용했을 때 기존 task의 성능이 저하되는 것을 관찰하였다. Franka의 시연으로 FT한 뒤 실제 WidowX를 다시 제어할 때에도 같은 현상이 나타날까?

이를 확인하려면 동일한 OpenVLA checkpoint에서 출발해 Franka의 같은 시연으로 각각 Full-FT와 LoRA FT를 진행한 뒤, FT 전후에 5.1절의 task들을 동일한 조건에서 다시 평가해 보면 된다. LoRA의 경우에는 Franka에서 학습한 변화량을 적용한 상태로 평가한다. WidowX에서는 공식 평가 코드에서와 같이 4.3절의 역정규화에는 BridgeData V2의 통계값을 사용해야 한다.

다시 두 컵의 예시로 돌아가 보자. FT 이후 WidowX가 분홍색 컵을 접시 위에 올리지 못했다고 하자. **분홍색 컵을 집으라고 했는데 파란색 컵을 향해 움직인 것일까? 아니면 분홍색 컵까지는 잘 찾아갔지만, 컵을 집어 올리지 못한 것일까?** 5.1.1절에서처럼 지시한 물체를 향해 움직였는지와 그 물체를 접시 위에 올렸는지를 따로 기록하면, 두 과정 중 어디에서 성능이 달라졌는지까지 살펴볼 수 있을 것이다.

그러면 7.3절의 질문과도 연결해 볼 수 있다. **여러 로봇의 시연을 함께 학습했을 때 특히 성능이 많이 향상되었던 task들은, 새로운 task에 대해 FT한 이후에도 그 이점을 유지할 수 있을까?**

-> 앞서 언급한 [RL’s Razor](https://arxiv.org/html/2509.04259v1#S3.F2)의 Fig. 2를 다시 살펴보자. 캔을 집어 올리는 성공률이 비슷하다면, 서랍을 여닫는 성공률도 비슷할까? SimplerEnv에서 OpenVLA-7B가 직접 캔을 집어 보고 그 결과를 보상으로 받아 학습한 경우(online RL), 성공한 시연을 따라 하도록 학습한 경우(supervised FT)보다 서랍을 여닫는 성능을 더 잘 유지하였다.

그러면 5.3절에서 살펴본 LoRA를 적용하더라도 어떤 방식으로 학습하는지에 따라 결과가 달라질까? [Simple Recipe Works](https://arxiv.org/html/2603.11653v3#S5.T3)의 Table 3을 보자. 저자들은 OpenVLA-OFT에 LoRA를 적용하고, LIBERO-Spatial의 5개 task를 하나씩 순서대로 학습시켰다. 여기서 살펴볼 값은 순차 학습에서 제외해 둔 나머지 5개 task의 평균 성공률(ZS)이다.

어떤 task를 제외하였을까? 5.2절에서 LIBERO-Spatial의 예시로 ‘쿠키 상자 옆의 검은 그릇을 접시 위에 올려라’라는 task를 살펴보았다. 후속 논문의 부록 H.1을 보면, 쿠키 상자 **위**에 있는 검은 그릇을 접시 위에 올리는 task는 순차 학습에 사용하였고, 쿠키 상자 **옆**에 있는 검은 그릇을 접시 위에 올리는 task는 평가용으로 남겨 두었다.

Table 3의 ZS와 ΔZS를 이용해 순차 학습을 시작하기 전의 평균 성공률을 구해 보면 51.5%이다. 학습용 5개 task를 supervised FT로 차례대로 학습시킨 뒤에는 1.1%까지 낮아졌고, online RL로 학습시킨 뒤에는 57.1%였다. 같은 모델에 LoRA를 적용하더라도 어떤 방식으로 학습시키는지에 따라 결과가 달라졌다.

여기서 한 가지 구분해 보자. 앞서 살펴본 ZS는 **다른 task를 차례로 학습하는 동안, 따로 남겨 둔 5개 task에서의 성능이 얼마나 유지되었는지**를 보여 준다. 그러면 순차 학습에서 가장 먼저 배운 task도 마지막까지 잘 수행하였을까? 이를 확인하려면 첫 번째 task를 학습한 직후와 마지막 task까지 학습한 뒤에 첫 번째 task의 성공률을 비교해야 한다.

다만 여기서는 동일한 로봇으로 여러 task를 수행하였다. Franka의 시연으로 FT한 뒤에도 WidowX가 지시한 색의 컵을 집어 접시 위에 올릴 수 있는지, 특히 여러 로봇의 시연을 함께 학습해서 얻었던 이점까지 유지되는지는 별도로 확인해야 한다.
