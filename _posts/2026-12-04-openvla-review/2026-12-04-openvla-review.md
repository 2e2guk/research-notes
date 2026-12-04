---
title: OpenVLA
slug: openvla-review
description: |-
  다음 항목들을 중점적으로 논문을 리뷰합니다.

  #문제
  1. 어떤 문제를 해결하는가? 
  2. 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?

  #해결
  1. 어떻게 해결하는가?
  2. 왜 그 방법을 설계하였는가? 다른 방법은 없으며, 논문에서 설계한 방식의 한계점은 어떻게 되는가?
  3. 해결 방법의 근거(실험적, 이론적)는 어떻게 되는가?
date: 2026-12-04
tags:
  - vla
  - architecture
series: ''
series_order: null
published: false
layout: post
related_posts: false
toc:
  sidebar: right
---

OpenVLA 공식 website: [https://openvla.github.io/](https://openvla.github.io/)

CoRL 2024 poster session

### 0. 요약

### 1. Problem #1

이 논문을 발표했을 당시에, **VLA model 들 대부분은 close-source이기 때문에, model architecture, training procedure, dataset mixture 등등의 정보가 제한**되어 있다.

##### **1.1** 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?

closed source라서,  model 에 대한 접근성이 많이 제한되기 때문에, 연구자들은 제한된 연구를 할 수 밖에 없는 상황이었다. 고로 실제 문제점이 되며,

1. 이러한 상황으로 인하여 VLA 분야의 발전 속도가 제한적인 상황이었다.
2. 기존 model을 출발점으로, 재현, 비교, 확장이 가능해야, 연구자들이 모든 것을 처음부터 구축하는 부담을 줄일 수 있다.
 고로, 이 문제를 해결해야 한다.

##### 1.2 어떻게 해결하는가?

OpenVLA는 open-source로, architecture, training procedure, dataset mixture, weight 등등을 모두 codebase 및 논문으로 공개하여 해결한다.

### 2. Problem #2

Robot embodiment, task 등이 달라질 때마다, 새로운 robot demonstrantion data 를 수집해야 하고, model이 apapt하고, deploy 할 수 있도록 해야 한다. 그러나 기존에는 제한된 자원에서도 효율적으로 이 작업을 수행할 수 있는 방법이 정립되어 있지 않다.

##### 2.1 주장하는 문제점이 실제 문제점이 되는가? 그 문제를 왜 해결해야 하는가?

새로운 robot embodiment, task가 주어질 때마다, model이 효율적으로 adapt하고, deploy될 수 없다면, cost 가 크게 발생하거나, 처음부터 다시 새로 설계를 해야 하기 때문에, 이는 문제가 된다. 

그리고, 이로 인해서 VLA 분야의 발전 속도가 느려지기 때문에, 이 문제를 해결해야 한다.

##### 2.2 어떻게 해결하는가?

새로운 robot embodiment나 task에 대해서, model 이 "효율적"으로 adapt 하고 deploy 하는 방법 중 하나는 FT(Fine-Tuning)이다. 효율적인 FT가 가능하도록 하기 위해서, 논문에서는 다음과 같은, 해결해야 하는 중요한 문제들과, 해결책을 제시한다.

### 3. Overall architecture

<figure><img src="./images/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-12-04%2015.07.26.png" alt=""><figcaption>Fig.1 Overall procedure of OpenVLA</figcaption></figure>

OpenVLA는 

4\. Limitations
